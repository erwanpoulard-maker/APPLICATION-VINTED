import { ensureCategory } from "@/lib/catalog/ensure";
import { splitColors } from "@/lib/catalog/attributes";
import { guessCategoryWithTitle, matchSize } from "@/lib/catalog/vinted";
import { writeListing } from "@/lib/sourcing/agents";
import { orderedSize, readFacts, toCheck } from "@/lib/sourcing/listing";
import { sourcingContext } from "@/lib/sourcing/store";
import { cleanChoice } from "@/lib/stock/evaluate";
import { stripFiller } from "@/lib/text/filler";
import { handle } from "../_auth";

/**
 * Écrit l'annonce d'un article venu de « Dropshipping », d'après les
 * photos prises par la personne. Ne remplit que les champs encore vides : une
 * correction faite à la main n'est jamais écrasée. Rien n'est publié.
 */
export const maxDuration = 120;

export async function POST(request: Request) {
  return handle(async () => {
    const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
    const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/i.test(body.id) ? body.id : null;
    const c = await sourcingContext();
    if (!id || !c) return { error: "Produit inconnu." };
    const { supabase, accountId } = c;
    const { data: product } = await supabase.from("sourcing_products").select("title, item_id, capture_facts, stock_choice").eq("id", id).maybeSingle();
    if (!product?.item_id) return { error: "Créez d’abord l’article." };
    const itemId = product.item_id;
    const { data: item } = await supabase
      .from("items")
      .select("title, presentation, brand_id, category_id, color, size_label, material, notes, categories(key)")
      .eq("id", itemId)
      .is("deleted_at", null)
      .maybeSingle();
    if (!item) return { error: "Article introuvable." };

    const { data: photos } = await supabase.from("photos").select("id, display_path").eq("item_id", itemId).or("retouch.is.null,retouch->>mannequin.is.null").neq("state", "corbeille").not("display_path", "is", null).order("sort_order").limit(12);
    const list = photos ?? [];
    if (!list.length) return { error: "Ajoutez vos photos de l’article." };
    const { data: signed } = await supabase.storage.from("photos").createSignedUrls(list.map((p) => p.display_path!), 600);
    const urls = (signed ?? []).flatMap((s) => (s.signedUrl ? [s.signedUrl] : []));
    if (urls.length !== list.length) return { error: "Photos inaccessibles, réessayez." };

    const draft = await writeListing(urls);

    // Images de boutique ou captures : sorties de l'annonce, rangées dans « Photos à trier ».
    const foreign = new Set(draft.photos.filter((p) => !p.own_photo && list[p.index]).map((p) => list[p.index].id));
    for (const photoId of foreign) {
      const { error } = await supabase.from("photos").update({ item_id: null, state: "a_trier", sort_order: null }).eq("id", photoId);
      if (error) throw new Error("photo non retirée");
    }
    const own = list.filter((p) => !foreign.has(p.id));
    if (!own.length) {
      await supabase.from("items").update({ main_photo_id: null }).eq("id", itemId);
      return { error: "Ces images ressemblent à des photos de boutique. Vinted demande des photos prises par vous : photographiez l’article reçu." };
    }

    // La photo où l'on voit l'article en entier passe devant.
    const main = list[draft.main_index];
    const ordered = main && !foreign.has(main.id) ? [main, ...own.filter((p) => p.id !== main.id)] : own;
    const viewOf = new Map(draft.photos.filter((p) => list[p.index]).map((p) => [list[p.index].id, p.view]));
    for (const [i, p] of ordered.entries()) await supabase.from("photos").update({ sort_order: i, view: viewOf.get(p.id) ?? null }).eq("id", p.id);

    const clean = (v: string | null) => (v && v.trim() ? v.trim() : null);
    const seen = { material: clean(draft.material), size: clean(draft.size), brand: clean(draft.brand), title: draft.title.trim() };
    const checks = toCheck(readFacts(product.capture_facts), seen, orderedSize(cleanChoice(product.stock_choice)));

    const guessed = item.categories?.key ?? guessCategoryWithTitle(draft.type, draft.title, draft.audience);
    const categoryId = item.category_id ?? (guessed ? await ensureCategory(supabase, accountId, guessed) : null);
    let brandId = item.brand_id;
    if (!brandId && seen.brand) {
      const { data: brand } = await supabase
        .from("brands")
        .upsert({ account_id: accountId, name: seen.brand.slice(0, 80), normalized: seen.brand.slice(0, 80).toLowerCase() }, { onConflict: "account_id,normalized" })
        .select("id")
        .single();
      brandId = brand?.id ?? null;
    }
    const { error } = await supabase
      .from("items")
      .update({
        main_photo_id: ordered[0].id,
        title: !item.title || item.title === product.title ? seen.title.slice(0, 120) || item.title : item.title,
        presentation: item.presentation ?? stripFiller(clean(draft.details)),
        brand_id: brandId,
        category_id: categoryId,
        color: item.color ?? clean(splitColors(draft.color).join(", ")),
        size_label: item.size_label ?? matchSize(guessed, seen.size),
        material: item.material ?? seen.material,
        notes: item.notes ?? (checks.length ? `À vérifier :\n${checks.join("\n")}` : null),
      })
      .eq("id", itemId);
    if (error) return { error: "L’annonce n’a pas pu être enregistrée, réessayez." };

    const defects = draft.defects.map((d) => d.trim()).filter(Boolean);
    if (defects.length) {
      const { count } = await supabase.from("item_defects").select("item_id", { count: "exact", head: true }).eq("item_id", itemId);
      if (!count) await supabase.from("item_defects").insert(defects.map((description) => ({ item_id: itemId, description })));
    }
    // « Acheté » seulement à la fin : la fiche produit reste à l'écran (vue « Gardés ») pendant le travail.
    await supabase.from("sourcing_products").update({ status: "achete" }).eq("id", id);
    return { ok: true, checks, removed: foreign.size };
  });
}
