import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { createClient } from "@/lib/supabase/server";
import { consumeAi } from "@/lib/acces/ia";
import { TWINS_PROMPT, TwinsOutputSchema, TwinsRequestSchema, type TwinSuggestion } from "@/lib/vision/twins";

/**
 * Cherche, dans une séance d'import, les vêtements déjà vus : plus haut dans la
 * séance (autre moment de prise de vue) ou déjà enregistrés comme articles.
 * Ne fusionne et ne rattache rien elle-même : l'écran d'import réunit ce qui est
 * sûr (avec « Annuler ») et demande pour le reste.
 */
export const maxDuration = 120;

/**
 * Reconnaître le MÊME jean parmi dix jeans bleus demande un modèle plus fin que
 * le regroupement : un seul appel par séance, le coût reste de quelques centimes.
 */
const TWINS_MODEL = process.env.VISION_TWINS_MODEL || "claude-sonnet-5-5";

const timeFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return Response.json({ error: "La reconnaissance visuelle n’est pas activée." }, { status: 503 });
  const supabase = await createClient();
  const { data: auth } = (await supabase?.auth.getUser()) ?? { data: null };
  if (!supabase || !auth?.user) return Response.json({ error: "Reconnectez-vous." }, { status: 401 });

  const parsed = TwinsRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Photos illisibles." }, { status: 400 });
  const { groups } = parsed.data;
  const refus = await consumeAi(40);
  if (refus) return Response.json({ error: refus }, { status: 403 });

  // Articles encore en stock, les plus récents d'abord.
  const { data: items } = await supabase
    .from("items")
    .select("id, code, title, main_photo:photos!items_main_photo_fk(thumb_path)")
    .is("deleted_at", null)
    .in("status", ["brouillon", "photos_a_valider", "pret", "publie", "reserve", "en_pause"])
    .not("main_photo_id", "is", null)
    .order("item_number", { ascending: false })
    .limit(40);
  const stock = (items ?? []).filter((i) => i.main_photo?.thumb_path);
  const { data: signed } = stock.length
    ? await supabase.storage.from("photos").createSignedUrls(stock.map((i) => i.main_photo!.thumb_path), 600)
    : { data: [] };
  const url = new Map((signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])));

  const content: Anthropic.ContentBlockParam[] = [{ type: "text", text: "Vêtements de la séance, dans l’ordre de prise de vue :" }];
  for (const g of groups) {
    const when = g.takenAt ? timeFmt.format(new Date(g.takenAt)) : "heure inconnue";
    content.push({ type: "text", text: `${g.single ? "Photo seule" : "Vêtement"} ${g.n} · ${when}${g.label ? ` · ${g.label}` : ""}` });
    for (const data of g.photos) content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data } });
  }
  const shown = stock.filter((i) => url.has(i.main_photo!.thumb_path));
  if (shown.length) {
    content.push({ type: "text", text: "Articles déjà en stock :" });
    for (const i of shown) {
      content.push({ type: "text", text: `Article ${i.code}${i.title ? ` : ${i.title}` : ""}` });
      content.push({ type: "image", source: { type: "url", url: url.get(i.main_photo!.thumb_path)! } });
    }
  }
  content.push({ type: "text", text: "Quels vêtements de la séance sont des doublons ?" });

  try {
    const response = await new Anthropic({ apiKey }).messages.parse({
      model: TWINS_MODEL,
      max_tokens: 4000,
      output_config: { effort: "high", format: zodOutputFormat(TwinsOutputSchema) },
      system: TWINS_PROMPT,
      messages: [{ role: "user", content }],
    });
    const numbers = new Set(groups.map((g) => g.n));
    const singles = new Set(groups.filter((g) => g.single).map((g) => g.n));
    const byCode = new Map(shown.map((i) => [i.code, i]));
    const seen = new Set<number>();
    const twins: TwinSuggestion[] = [];
    for (const t of response.parsed_output?.twins ?? []) {
      const confidence = Math.max(0, Math.min(1, t.confidence));
      if (!numbers.has(t.group) || seen.has(t.group) || confidence < 0.5) continue;
      const item = t.sameAsCode ? byCode.get(t.sameAsCode.trim()) : undefined;
      if (item) twins.push({ group: t.group, target: { kind: "item", itemId: item.id, code: item.code, title: item.title }, confidence, reason: t.reason });
      // Un vêtement va vers un vêtement plus haut ; une photo seule vers n'importe quel vêtement.
      else if (t.sameAsGroup != null && numbers.has(t.sameAsGroup) && !singles.has(t.sameAsGroup) && (singles.has(t.group) || t.sameAsGroup < t.group))
        twins.push({ group: t.group, target: { kind: "group", n: t.sameAsGroup }, confidence, reason: t.reason });
      else continue;
      seen.add(t.group);
    }
    return Response.json({ twins });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return Response.json({ error: "La clé de reconnaissance visuelle est refusée." }, { status: 503 });
    console.error("doublons:", error);
    return Response.json({ error: "Le service de reconnaissance visuelle ne répond pas, réessayez." }, { status: 502 });
  }
}
