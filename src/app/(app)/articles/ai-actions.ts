"use server";

import { isMannequin } from "@/lib/photos/retouch";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { createClient } from "@/lib/supabase/server";
import { ITEM_PROPOSAL_PROMPT, ItemProposalSchema, VISION_MODEL } from "@/lib/vision/schema";
import { guessCategoryWithTitle } from "@/lib/catalog/vinted";
import { consumeAi } from "@/lib/acces/ia";
import { splitColors } from "@/lib/catalog/attributes";
import { stripFiller } from "@/lib/text/filler";

export interface ItemProposal {
  title: string;
  details: string | null;
  brand: string | null;
  color: string | null;
  size: string | null;
  material: string | null;
  defects: string[];
  /** Catégorie Vinted probable (clé du catalogue). */
  categoryKey: string | null;
}

/**
 * Relit les photos d'un article déjà créé et propose titre, présentation,
 * marque, couleur… Rien n'est enregistré : la fiche se remplit, la personne valide.
 */
export async function proposeFromPhotos(itemId: string): Promise<{ proposal?: ItemProposal; error?: string }> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { error: "La reconnaissance visuelle n’est pas activée (clé manquante dans Vercel)." };
  const supabase = await createClient();
  if (!supabase) return { error: "La base de données n’est pas branchée." };

  const { data: photos } = await supabase
    .from("photos")
    .select("display_path, thumb_path, retouch")
    .eq("item_id", itemId)
    .neq("state", "corbeille")
    .order("sort_order")
    .limit(12);
  const paths = (photos ?? []).filter((p) => !isMannequin(p.retouch)).slice(0, 10).map((p) => p.display_path ?? p.thumb_path).filter((p): p is string => !!p);
  if (paths.length === 0) return { error: "Cet article n’a pas encore de photo." };
  const { data: signed } = await supabase.storage.from("photos").createSignedUrls(paths, 600);
  const urls = (signed ?? []).flatMap((s) => (s.signedUrl ? [s.signedUrl] : []));
  if (urls.length === 0) return { error: "Photos inaccessibles, réessayez." };

  const refus = await consumeAi(urls.length);
  if (refus) return { error: refus };

  const { data: brands } = await supabase.from("brands").select("name").limit(200);
  const known = (brands ?? []).map((b) => b.name);

  const content: Anthropic.ContentBlockParam[] = urls.map((url) => ({ type: "image", source: { type: "url", url } }));
  content.push({
    type: "text",
    text: (known.length ? `Marques que cette personne vend souvent : ${known.join(", ")}. ` : "") + "Décris ce vêtement pour son annonce.",
  });

  try {
    const response = await new Anthropic({ apiKey }).messages.parse({
      model: VISION_MODEL,
      max_tokens: 4000,
      output_config: { effort: "medium", format: zodOutputFormat(ItemProposalSchema) },
      system: ITEM_PROPOSAL_PROMPT,
      messages: [{ role: "user", content }],
    });
    const out = response.parsed_output;
    if (!out) return { error: "L’analyse n’a pas abouti, réessayez." };
    const clean = (v: string | null) => (v && v.trim() ? v.trim() : null);
    return {
      proposal: {
        title: out.title.trim(),
        details: stripFiller(clean(out.details)),
        brand: clean(out.brand),
        color: clean(splitColors(out.color).join(", ")),
        size: clean(out.size),
        material: clean(out.material),
        defects: out.defects.map((d) => d.trim()).filter(Boolean),
        categoryKey: guessCategoryWithTitle(out.type, out.title, out.audience),
      },
    };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return { error: "La clé de reconnaissance visuelle est refusée : vérifiez-la dans Vercel." };
    console.error("proposition IA:", error);
    return { error: "Le service de reconnaissance visuelle ne répond pas, réessayez." };
  }
}
