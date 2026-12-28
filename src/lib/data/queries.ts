import "server-only";

import { DEFAULT_CONDITION } from "@/lib/domain/completion";
import { MEASURE_LABELS, resolveCategory } from "@/lib/catalog/vinted";
import { createClient } from "@/lib/supabase/server";
import type { Json, Tables } from "@/lib/supabase/database.types";
import type { ItemStatus } from "@/lib/domain/status";
import { effectiveTemplate } from "@/lib/text/templates";
import { retouchState } from "@/lib/photos/retouch";
import { cheminDecoupe } from "@/lib/photos/detourage/chemin";
import { lesNumeros } from "./numeros";
import { CREATION_STATUSES, getReadiness, readyStatus } from "./readiness";
import type { ListingTemplate } from "@/lib/domain/listing-templates";

/**
 * Lectures de données côté serveur. Toutes passent par le client de
 * l'utilisateur connecté : les règles RLS limitent chaque requête à son compte.
 * Chaque fonction retourne null si la base n'est pas encore branchée.
 */

export interface DashboardStats {
  inStock: number;
  toPrepare: number;
  onSale: number;
  soldThisMonth: number;
  revenueThisMonthCents: number;
  /** Total des prix d'achat des articles en stock. */
  purchaseInStockCents: number;
  dueReminders: number;
  /** Article de chaque rappel échu (ou l'id du rappel s'il n'a pas d'article). */
  dueReminderItemIds: string[];
  photosToSort: number;
  readyToPublish: number;
  byStatus: Partial<Record<ItemStatus, number>>;
}

const ACTIVE: ItemStatus[] = ["brouillon", "photos_a_valider", "pret", "publie", "reserve", "en_pause"];

export async function getDashboardStats(): Promise<DashboardStats | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [items, sales, reminders, photos] = await Promise.all([
    supabase.from("items").select("id, status, purchase_price_cents").is("deleted_at", null).in("status", ACTIVE),
    supabase.from("sales").select("sale_price_cents").gte("sold_at", monthStart.toISOString()),
    supabase.from("reminders").select("id, item_id, items(deleted_at)").eq("status", "a_faire").lte("due_at", new Date().toISOString()).limit(1000),
    supabase.from("photos").select("id", { count: "exact", head: true }).in("state", ["a_trier", "proposee"]),
  ]);

  // En création, « prêt » se calcule d'après la fiche (même règle que la page « À publier »).
  const readiness = await getReadiness(
    supabase,
    (items.data ?? []).filter((r) => CREATION_STATUSES.includes(r.status)).map((r) => r.id),
  );
  const byStatus: Partial<Record<ItemStatus, number>> = {};
  for (const row of items.data ?? []) {
    const st = readyStatus(row.status, readiness.get(row.id));
    byStatus[st] = (byStatus[st] ?? 0) + 1;
  }

  // Le rappel d'un article supprimé n'est plus à faire.
  const rappels = (reminders.data ?? []).filter((r) => !r.items?.deleted_at);

  return {
    inStock: items.data?.length ?? 0,
    toPrepare: (byStatus.brouillon ?? 0) + (byStatus.photos_a_valider ?? 0),
    onSale: byStatus.publie ?? 0,
    readyToPublish: byStatus.pret ?? 0,
    soldThisMonth: sales.data?.length ?? 0,
    revenueThisMonthCents: (sales.data ?? []).reduce((s, r) => s + r.sale_price_cents, 0),
    purchaseInStockCents: (items.data ?? []).reduce((s, r) => s + (r.purchase_price_cents ?? 0), 0),
    dueReminders: rappels.length,
    dueReminderItemIds: rappels.map((r) => r.item_id ?? r.id),
    photosToSort: photos.count ?? 0,
    byStatus,
  };
}

export type ItemListRow = Pick<
  Tables<"items">,
  "id" | "code" | "item_number" | "title" | "status" | "size_label" | "color" | "condition" | "current_price_cents" | "purchase_price_cents" | "created_at"
> & {
  /** Le numéro écrit par la personne (« 1.15 »), s'il y en a un. */
  numero: string | null;
  brand: string | null;
  category: string | null;
  categoryKey: string | null;
  /** Photo principale : le vêtement détouré s'il l'est déjà, sinon la photo telle quelle. */
  cutUrl: string | null;
  photoUrl: string | null;
  displayPath: string | null;
  dueReminder: boolean;
  thumbUrl: string | null;
  /** En création : ce qui manque pour publier (vide = prêt). */
  missing: string[];
};

export async function listItems(filter?: { status?: ItemStatus }): Promise<ItemListRow[] | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  let query = supabase
    .from("items")
    .select(
      "id, code, item_number, title, status, size_label, color, condition, current_price_cents, purchase_price_cents, created_at, brands(name), categories(name, key), main_photo:photos!items_main_photo_fk(thumb_path, display_path)",
    )
    .is("deleted_at", null)
    .order("item_number", { ascending: false })
    .limit(500);
  // « À préparer » et « Prêt à publier » se calculent : on filtre après coup.
  const derived = filter?.status && CREATION_STATUSES.includes(filter.status);
  if (derived) query = query.in("status", CREATION_STATUSES);
  else if (filter?.status) query = query.eq("status", filter.status);

  const [{ data, error }, due, numeros] = await Promise.all([
    query,
    supabase.from("reminders").select("item_id").eq("status", "a_faire").lte("due_at", new Date().toISOString()),
    lesNumeros(),
  ]);
  if (error) throw error;
  const dueSet = new Set((due.data ?? []).map((r) => r.item_id));
  const readiness = await getReadiness(
    supabase,
    (data ?? []).filter((r) => CREATION_STATUSES.includes(r.status)).map((r) => r.id),
  );
  const rows = (data ?? [])
    .map((r) => ({ ...r, condition: r.condition ?? DEFAULT_CONDITION, status: readyStatus(r.status, readiness.get(r.id)), missing: readiness.get(r.id)?.missing ?? [] }))
    .filter((r) => !derived || r.status === filter!.status || (filter!.status === "brouillon" && r.status === "photos_a_valider"));
  const signed = await signPhotoPaths(
    supabase,
    rows.flatMap(({ main_photo: p }) => (p ? [p.thumb_path, p.display_path, p.display_path ? cheminDecoupe(p.display_path) : null] : [])),
  );
  const url = (path: string | null | undefined) => (path ? (signed.get(path) ?? null) : null);

  return rows.map(({ brands, categories, main_photo, ...row }) => ({
    ...row,
    numero: numeros.par.get(row.id) ?? null,
    brand: brands?.name ?? null,
    category: categories?.name ?? null,
    categoryKey: categories?.key ?? null,
    cutUrl: main_photo?.display_path ? url(cheminDecoupe(main_photo.display_path)) : null,
    photoUrl: url(main_photo?.display_path),
    displayPath: main_photo?.display_path ?? null,
    dueReminder: dueSet.has(row.id),
    thumbUrl: main_photo?.thumb_path ? (signed.get(main_photo.thumb_path) ?? null) : null,
  }));
}

type PhotoRow = {
  id: string;
  thumb_path: string;
  display_path: string | null;
  sort_order: number | null;
  original_filename: string;
  retouch?: Json | null;
};

/** Photos d'un article ; marche aussi avant l'ajout de la colonne « retouch ». */
async function itemPhotos(supabase: ServerClient, itemId: string): Promise<{ rows: PhotoRow[]; retouchReady: boolean }> {
  const base = "id, thumb_path, display_path, sort_order, original_filename";
  const withRetouch = await supabase.from("photos").select(`${base}, retouch`).eq("item_id", itemId).neq("state", "corbeille").order("sort_order");
  if (!withRetouch.error) return { rows: (withRetouch.data ?? []) as PhotoRow[], retouchReady: true };
  const plain = await supabase.from("photos").select(base).eq("item_id", itemId).neq("state", "corbeille").order("sort_order");
  return { rows: (plain.data ?? []) as PhotoRow[], retouchReady: false };
}

/** Même règle que retouch-render.ts : les fichiers retouchés sont à côté de l'original. */
export function retouchPathsOf(displayPath: string) {
  const dir = displayPath.slice(0, displayPath.lastIndexOf("/"));
  return { display: `${dir}/retouche.webp`, thumb: `${dir}/retouche-thumb.webp` };
}

export async function getItemByCode(code: string) {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data: item, error } = await supabase
    .from("items")
    .select("*, brands(name), categories(name, key, vinted_path)")
    .eq("code", code)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw error;
  if (!item) return { item: null } as const;

  const [measures, prices, history, reminders, photos, defects] = await Promise.all([
    supabase.from("item_measurements").select("value_cm, measure_definitions(key, label, sort_order)").eq("item_id", item.id),
    supabase.from("price_history").select("*").eq("item_id", item.id).order("effective_at", { ascending: false }),
    supabase.from("item_status_history").select("*").eq("item_id", item.id).order("changed_at", { ascending: false }).limit(20),
    supabase.from("reminders").select("*").eq("item_id", item.id).eq("status", "a_faire").order("due_at"),
    itemPhotos(supabase, item.id),
    supabase.from("item_defects").select("description").eq("item_id", item.id),
  ]);
  const retouchOf = (p: PhotoRow) => (retouchState(p.retouch) === "done" && p.display_path ? retouchPathsOf(p.display_path) : null);
  const mainPath = photos.rows[0]?.display_path ?? null;
  const signed = await signPhotoPaths(supabase, [
    mainPath ? cheminDecoupe(mainPath) : null,
    ...photos.rows.flatMap((p) => {
      const r = retouchOf(p);
      return [p.thumb_path, p.display_path, r?.display ?? null, r?.thumb ?? null];
    }),
  ]);

  return {
    item: { ...item, numero: item.numero ?? null, condition: item.condition ?? DEFAULT_CONDITION },
    measures: (measures.data ?? [])
      .map((m) => ({
        key: m.measure_definitions?.key ?? "",
        label: m.measure_definitions?.label ?? "",
        order: m.measure_definitions?.sort_order ?? 0,
        valueCm: Number(m.value_cm),
      }))
      .sort((a, b) => a.order - b.order),
    defects: (defects.data ?? []).map((d) => d.description),
    prices: prices.data ?? [],
    history: history.data ?? [],
    reminders: reminders.data ?? [],
    /** Le vêtement de la photo principale, détouré pour l'affichage. */
    cutUrl: mainPath ? (signed.get(cheminDecoupe(mainPath)) ?? null) : null,
    /** Faux tant que la colonne « retouch » n'existe pas dans la base (ajout-retouche.sql). */
    retouchReady: photos.retouchReady,
    photos: photos.rows.map((p) => {
      const r = retouchOf(p);
      const originalUrl = (p.display_path && signed.get(p.display_path)) ?? signed.get(p.thumb_path) ?? null;
      const originalThumb = signed.get(p.thumb_path) ?? null;
      return {
        id: p.id,
        name: p.original_filename,
        // Version montrée et envoyée sur Vinted : la retouche si elle existe.
        thumbUrl: (r && signed.get(r.thumb)) ?? originalThumb,
        displayUrl: (r && signed.get(r.display)) ?? originalUrl,
        originalUrl,
        originalThumbUrl: originalThumb,
        thumbPath: p.thumb_path,
        displayPath: p.display_path,
        retouch: (p.retouch ?? null) as Json | null,
      };
    }),
  } as const;
}

export async function listOpenReminders() {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("reminders")
    .select("id, kind, due_at, item_id, items(code, title, current_price_cents, deleted_at)")
    .eq("status", "a_faire")
    .order("due_at")
    .limit(200);
  if (error) throw error;
  return { rows: (data ?? []).filter((r) => !r.items?.deleted_at), now: Date.now() };
}

export async function getSettings() {
  const supabase = await createClient();
  if (!supabase) return null;
  const [settings, categories, mappings] = await Promise.all([
    supabase.from("account_settings").select("*").limit(1).maybeSingle(),
    supabase.from("categories").select("id, name, account_id, sort_order, measure_definitions(key, label, required, sort_order)").order("sort_order"),
    supabase.from("excel_column_mappings").select("id, name, last_used_at").order("last_used_at", { ascending: false }),
  ]);
  return { settings: settings.data, categories: categories.data ?? [], mappings: mappings.data ?? [] };
}

/** Articles voisins par numéro (A-0004 ← A-0005 → A-0006), pour enchaîner les fiches. */
export async function getItemNeighbours(itemNumber: number) {
  const supabase = await createClient();
  if (!supabase) return { prev: null, next: null };
  const [prev, next] = await Promise.all([
    supabase.from("items").select("code").is("deleted_at", null).lt("item_number", itemNumber).order("item_number", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("items").select("code").is("deleted_at", null).gt("item_number", itemNumber).order("item_number").limit(1).maybeSingle(),
  ]);
  return { prev: prev.data?.code ?? null, next: next.data?.code ?? null };
}

/**
 * Articles à mesurer (page « Mesures à saisir ») : pas encore vendus, avec les
 * mesures attendues pour leur catégorie et celles déjà saisies.
 */
export async function listItemsForMeasures(onlyMissing: boolean) {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("items")
    .select(
      "id, code, title, size_label, categories(key, name), brands(name), main_photo:photos!items_main_photo_fk(thumb_path), item_measurements(value_cm, measure_definitions(key))",
    )
    .is("deleted_at", null)
    .in("status", ["brouillon", "photos_a_valider", "pret", "publie", "reserve", "en_pause"])
    .order("item_number")
    .limit(300);
  if (error) throw error;
  const [signed, numeros] = await Promise.all([signPhotoPaths(supabase, (data ?? []).map((r) => r.main_photo?.thumb_path ?? null)), lesNumeros()]);
  const rows = (data ?? []).map((r) => {
    const cat = resolveCategory(r.categories?.key);
    const values: Record<string, number> = {};
    for (const m of r.item_measurements ?? []) if (m.measure_definitions?.key) values[m.measure_definitions.key] = Number(m.value_cm);
    return {
      id: r.id,
      code: r.code,
      numero: numeros.par.get(r.id) ?? null,
      title: r.title,
      size: r.size_label,
      category: cat?.path ?? r.categories?.name ?? null,
      categoryKey: cat?.key ?? null,
      brand: r.brands?.name ?? null,
      categoryKnown: !!cat,
      thumbUrl: r.main_photo?.thumb_path ? (signed.get(r.main_photo.thumb_path) ?? null) : null,
      fields: (cat?.measures ?? []).map((key) => ({ key, label: MEASURE_LABELS[key] })),
      values,
    };
  });
  return onlyMissing ? rows.filter((r) => Object.keys(r.values).length === 0 && (r.fields.length > 0 || !r.category)) : rows;
}

/** Marques déjà utilisées : la liste grandit toute seule à chaque article. */
export async function listBrands(): Promise<string[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase.from("brands").select("name").order("name").limit(500);
  return (data ?? []).map((b) => b.name);
}

export async function listCategories() {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase.from("categories").select("id, name").order("sort_order");
  return data ?? [];
}

/**
 * Articles saisis avant la séance photo (brouillons sans photo), du plus
 * ancien au plus récent : l'import propose de leur attribuer les vêtements
 * dans cet ordre.
 */
export async function listItemsAwaitingPhotos() {
  const supabase = await createClient();
  if (!supabase) return [];
  const since = new Date(Date.now() - 14 * 24 * 3600 * 1000).toISOString();
  const [{ data }, numeros] = await Promise.all([
    supabase
      .from("items")
      .select("id, code, title, item_number, photos!photos_item_id_fkey(count)")
      .is("deleted_at", null)
      .in("status", ["brouillon", "photos_a_valider"])
      .gte("created_at", since)
      .order("item_number")
      .limit(200),
    lesNumeros(),
  ]);
  return (data ?? [])
    .filter((i) => (i.photos?.[0]?.count ?? 0) === 0)
    .map(({ id, code, title }) => ({ id, code, title, numero: numeros.par.get(id) ?? null }));
}

type ServerClient = NonNullable<Awaited<ReturnType<typeof createClient>>>;

/** Liens temporaires (1 h) vers les photos : le stockage est privé. */
export async function signPhotoPaths(supabase: ServerClient, paths: (string | null)[]): Promise<Map<string, string>> {
  const list = [...new Set(paths.filter((p): p is string => !!p))];
  const out = new Map<string, string>();
  if (list.length === 0) return out;
  const { data } = await supabase.storage.from("photos").createSignedUrls(list, 3600);
  for (const row of data ?? []) if (row.path && row.signedUrl) out.set(row.path, row.signedUrl);
  return out;
}

/** Photos envoyées mais rattachées à aucun article, des plus récentes aux plus anciennes. */
export async function listUnsortedPhotos(limit = 200) {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("photos")
    .select("id, thumb_path, original_filename, taken_at")
    .eq("state", "a_trier")
    .is("item_id", null)
    .order("taken_at", { ascending: false, nullsFirst: true })
    .limit(limit);
  const signed = await signPhotoPaths(supabase, (data ?? []).map((p) => p.thumb_path));
  return (data ?? []).map((p) => ({ id: p.id, name: p.original_filename, takenAt: p.taken_at, thumbUrl: signed.get(p.thumb_path) ?? null }));
}

/** Photos à la corbeille, pas rattachées : restaurables ou supprimables pour de bon. */
export async function listTrashedPhotos(limit = 300) {
  const supabase = await createClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("photos")
    .select("id, thumb_path, original_filename, taken_at, trashed_at")
    .eq("state", "corbeille")
    .is("item_id", null)
    .order("trashed_at", { ascending: false, nullsFirst: false })
    .limit(limit);
  const signed = await signPhotoPaths(supabase, (data ?? []).map((p) => p.thumb_path));
  return (data ?? []).map((p) => ({ id: p.id, name: p.original_filename, takenAt: p.taken_at, thumbUrl: signed.get(p.thumb_path) ?? null }));
}

export type UnsortedPhoto = NonNullable<Awaited<ReturnType<typeof listUnsortedPhotos>>>[number];

/** Modèles de titre et de description du compte (les anciens modèles par défaut sont remplacés). */
export async function getTextTemplates(): Promise<TextTemplates> {
  const supabase = await createClient();
  if (!supabase) return { titre: effectiveTemplate("titre", null), description: effectiveTemplate("description", null), custom: [] };
  const [{ data }, custom] = await Promise.all([
    supabase.from("text_templates").select("kind, template, priority").is("category_id", null).order("priority", { ascending: false }),
    listListingTemplates(),
  ]);
  const pick = (kind: "titre" | "description") => effectiveTemplate(kind, data?.find((t) => t.kind === kind)?.template);
  return { titre: pick("titre"), description: pick("description"), custom };
}

export interface TextTemplates {
  titre: string;
  description: string;
  /** Modèles nommés (« Jean Levi's »…), choisis par fiche ou par catégorie. */
  custom: ListingTemplate[];
}

/** Modèles d'annonce nommés. Liste vide tant que la mise à jour de la base n'est pas faite. */
export async function listListingTemplates(): Promise<ListingTemplate[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("listing_templates")
    .select("id, name, category_key, title_template, description_template")
    .order("sort_order")
    .order("name");
  if (error) return [];
  return data ?? [];
}
