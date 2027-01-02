import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { estimateJeanSize, jambeInterieure, normalizeBrand, parseWrittenJeanSize, pickGuide, formatJeanSize, type JeanSize, type SizeGuide, type SizeGuideData } from "./jeans";

type Client = SupabaseClient<Database>;

/** Jeans du catalogue (femme ou homme) : les seuls concernés par le barème pour l'instant. */
export function jeanAudience(categoryKey: string | null | undefined): "homme" | "femme" | null {
  if (!categoryKey || !/\.jeans(\.|$)/.test(categoryKey)) return null;
  if (categoryKey.startsWith("h.")) return "homme";
  if (categoryKey.startsWith("f.")) return "femme";
  return null;
}

/** Barèmes lisibles par le compte. Null si la table n'est pas encore installée. */
export async function loadSizeGuides(supabase: Client): Promise<SizeGuide[] | null> {
  // Table ajoutée par la migration size_guides (types générés pas encore à jour).
  const { data, error } = await (supabase as unknown as SupabaseClient)
    .from("size_guides")
    .select("brand, garment, audience, data")
    .order("account_id", { ascending: false, nullsFirst: false });
  if (error) return null;
  return (data ?? []).map((g) => ({ brand: g.brand as string, garment: g.garment as string, audience: g.audience as string, data: g.data as SizeGuideData }));
}

export interface ItemSizing {
  estimate: JeanSize;
  /** Barème d'une autre marque utilisé par défaut (W et L restent des pouces partout). */
  otherBrandGuide: string | null;
  /** Taille à enregistrer sur la fiche, ou null s'il n'y a rien à changer. */
  proposed: string | null;
  /** La taille de l'étiquette et celle des mesures ne concordent pas. */
  conflict: string | null;
}

/**
 * Taille d'un jean d'après ses mesures, en respectant ce qui est déjà connu :
 * une taille lue sur l'étiquette garde toujours son W ; les mesures complètent
 * seulement le L et la correspondance FR.
 */
export function sizingForItem(
  guides: SizeGuide[],
  item: { categoryKey: string | null | undefined; brand: string | null | undefined; sizeLabel: string | null | undefined },
  measures: Record<string, number | undefined>,
): ItemSizing | null {
  const audience = jeanAudience(item.categoryKey);
  if (!audience) return null;
  const picked = pickGuide(guides, item.brand, audience);
  if (!picked) return null;
  const { guide, sameBrand } = picked;
  const estimate = estimateJeanSize(
    guide.data,
    { waistCm: measures.tour_taille, inseamCm: jambeInterieure(measures).cm, legOpeningCm: measures.bas_jambe },
    { suggestModel: sameBrand && normalizeBrand(item.brand) === "levi's" },
  );
  if (!estimate) return null;

  const current = item.sizeLabel?.trim() || null;
  let proposed: string | null = estimate.label;
  let conflict: string | null = null;
  if (current) {
    const written = parseWrittenJeanSize(current);
    if (!written) {
      proposed = null;
    } else if (estimate.w.length && !estimate.w.includes(written.w)) {
      conflict = `L’étiquette indique W${written.w}, vos mesures donnent ${estimate.w.map((w) => `W${w}`).join(" ou ")} : la taille de l’étiquette est gardée.`;
      proposed = null;
    } else {
      const l = written.l ?? estimate.l;
      const fr = guide.data.waist.find((r) => r.w === written.w)?.fr ?? null;
      proposed = formatJeanSize([written.w], l, fr);
    }
    if (proposed === current) proposed = null;
  }
  return { estimate, otherBrandGuide: sameBrand ? null : guide.brand, proposed, conflict };
}
