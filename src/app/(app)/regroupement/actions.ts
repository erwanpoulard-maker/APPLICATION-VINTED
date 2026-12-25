"use server";

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { refresh } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { consumeAi } from "@/lib/acces/ia";
import { VISION_MODEL } from "@/lib/vision/schema";

export interface MatchCandidate {
  itemId: string;
  code: string;
  title: string | null;
  thumbUrl: string | null;
  /** 0 à 1. */
  confidence: number;
  reason: string;
}

const MatchSchema = z.object({
  matches: z.array(z.object({ code: z.string(), confidence: z.number(), reason: z.string() })),
});

const MATCH_PROMPT = `Tu aides une personne qui revend des vêtements d'occasion. Une photo a été oubliée lors de l'import : elle appartient sans doute à un article déjà créé.
Tu reçois d'abord la photo à ranger, puis la photo principale de chaque article candidat, précédée de son code.
La photo à ranger peut être un gros plan (étiquette, détail, défaut) : compare le tissu, la couleur, le motif, les logos, les coutures.
Donne au plus 3 articles qui pourraient correspondre, du plus probable au moins probable, avec :
- code : le code exact de l'article (ex. A-0012),
- confidence : de 0 à 1, ta certitude que c'est bien CE vêtement. Sois prudent : deux vêtements peuvent beaucoup se ressembler. Au-dessus de 0,8 seulement si un détail précis concorde (même logo, même motif, même étiquette).
- reason : en quelques mots ce qui concorde ou ce qui laisse un doute.
Si aucun ne correspond vraiment, renvoie une liste vide.`;

/**
 * Cherche à quel article existant appartient une photo « à trier ».
 * Ne rattache rien : la personne choisit parmi les propositions.
 */
export async function findMatchingItems(photoId: string): Promise<{ matches?: MatchCandidate[]; error?: string }> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { error: "La reconnaissance visuelle n’est pas activée (clé manquante dans Vercel)." };
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };

  const { data: photo } = await supabase.from("photos").select("display_path, thumb_path").eq("id", photoId).single();
  const photoPath = photo?.display_path ?? photo?.thumb_path;
  if (!photoPath) return { error: "Photo introuvable." };

  // Articles encore en stock, les plus récents d'abord : une photo oubliée vient en général d'une séance récente.
  const { data: items } = await supabase
    .from("items")
    .select("id, code, title, main_photo:photos!items_main_photo_fk(thumb_path)")
    .is("deleted_at", null)
    .in("status", ["brouillon", "photos_a_valider", "pret", "publie", "reserve", "en_pause"])
    .not("main_photo_id", "is", null)
    .order("item_number", { ascending: false })
    .limit(60);
  const candidates = (items ?? []).filter((i) => i.main_photo?.thumb_path);
  if (candidates.length === 0) return { matches: [] };

  const paths = [photoPath, ...candidates.map((c) => c.main_photo!.thumb_path)];
  const { data: signed } = await supabase.storage.from("photos").createSignedUrls(paths, 600);
  const url = new Map((signed ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as const] : [])));
  const target = url.get(photoPath);
  if (!target) return { error: "Photo inaccessible, réessayez." };

  const refus = await consumeAi(15);
  if (refus) return { error: refus };

  const content: Anthropic.ContentBlockParam[] = [
    { type: "text", text: "Photo à ranger :" },
    { type: "image", source: { type: "url", url: target } },
  ];
  for (const c of candidates) {
    const u = url.get(c.main_photo!.thumb_path);
    if (!u) continue;
    content.push({ type: "text", text: `Article ${c.code}${c.title ? ` : ${c.title}` : ""}` });
    content.push({ type: "image", source: { type: "url", url: u } });
  }
  content.push({ type: "text", text: "À quel article appartient la photo à ranger ?" });

  try {
    const response = await new Anthropic({ apiKey }).messages.parse({
      model: VISION_MODEL,
      max_tokens: 2000,
      output_config: { effort: "medium", format: zodOutputFormat(MatchSchema) },
      system: MATCH_PROMPT,
      messages: [{ role: "user", content }],
    });
    const byCode = new Map(candidates.map((c) => [c.code, c]));
    const matches = (response.parsed_output?.matches ?? []).flatMap((m) => {
      const c = byCode.get(m.code.trim());
      if (!c) return [];
      return [
        {
          itemId: c.id,
          code: c.code,
          title: c.title,
          thumbUrl: url.get(c.main_photo!.thumb_path) ?? null,
          confidence: Math.max(0, Math.min(1, m.confidence)),
          reason: m.reason,
        },
      ];
    });
    return { matches: matches.slice(0, 3) };
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) return { error: "La clé de reconnaissance visuelle est refusée : vérifiez-la dans Vercel." };
    console.error("recherche d'article:", error);
    return { error: "Le service de reconnaissance visuelle ne répond pas, réessayez." };
  }
}

/** Écarte une photo « à trier » (corbeille, rien n'est supprimé). */
export async function trashUnsorted(photoId: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };
  const { error } = await supabase
    .from("photos")
    .update({ state: "corbeille", trashed_at: new Date().toISOString(), trash_reason: "écartée depuis « à trier »" })
    .eq("id", photoId)
    .is("item_id", null);
  if (error) return { error: "Photo non écartée, réessayez." };
  refresh();
  return {};
}

/** Écarte plusieurs photos « à trier » d'un coup (corbeille, restaurables). */
export async function trashUnsortedMany(photoIds: string[]): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };
  const { error } = await supabase
    .from("photos")
    .update({ state: "corbeille", trashed_at: new Date().toISOString(), trash_reason: "écartée depuis « à trier »" })
    .in("id", photoIds)
    .is("item_id", null);
  if (error) return { error: "Photos non écartées, réessayez." };
  refresh();
  return {};
}

/** Sort des photos de la corbeille : elles repartent « à trier ». */
export async function restoreMany(photoIds: string[]): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };
  const { error } = await supabase
    .from("photos")
    .update({ state: "a_trier", trashed_at: null, trash_reason: null })
    .in("id", photoIds)
    .eq("state", "corbeille");
  if (error) return { error: "Photos non restaurées, réessayez." };
  refresh();
  return {};
}

/**
 * Suppression définitive (après confirmation à l'écran) : seulement des photos
 * déjà à la corbeille. Les fichiers en ligne sont effacés ; les originaux
 * restent sur le PC. Une photo supprimée pourra être réimportée.
 */
export async function deleteForever(photoIds: string[]): Promise<{ error?: string; deleted?: number }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };
  const { data: rows } = await supabase.from("photos").select("id, display_path, thumb_path").in("id", photoIds).eq("state", "corbeille");
  const list = rows ?? [];
  if (list.length === 0) return { deleted: 0 };
  const paths = list.flatMap((r) => [r.display_path, r.thumb_path]).filter((p): p is string => !!p);
  if (paths.length) {
    const { error } = await supabase.storage.from("photos").remove(paths);
    if (error) return { error: "Fichiers non supprimés, réessayez." };
  }
  const { error } = await supabase.from("photos").delete().in("id", list.map((r) => r.id));
  if (error) return { error: "Photos non supprimées, réessayez." };
  refresh();
  return { deleted: list.length };
}
