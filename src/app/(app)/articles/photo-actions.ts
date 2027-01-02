"use server";

import type { ItemPhoto } from "./[code]/item-photos";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getItemByCode } from "@/lib/data/queries";
import { isMannequin } from "@/lib/photos/retouch";

/**
 * Gestion des photos depuis la fiche article. Toutes les écritures passent
 * par le client de l'utilisateur : les règles RLS limitent à son compte.
 * La première photo (sort_order 0) est toujours la photo principale.
 */

export interface PhotoActionResult {
  error?: string;
}

async function client() {
  const supabase = await createClient();
  if (!supabase) throw new Error("Base non branchée");
  return supabase;
}

/** Une image créée par IA n'est jamais la photo principale : une vraie photo passe devant, et sans vraie photo il n'y a pas de principale. */
async function vraieEnPremier(supabase: Awaited<ReturnType<typeof client>>, ids: string[]): Promise<{ ordre: string[]; principale: string | null }> {
  if (!ids.length) return { ordre: ids, principale: null };
  const { data } = await supabase.from("photos").select("id, retouch").in("id", ids);
  const ia = new Set((data ?? []).filter((p) => isMannequin(p.retouch)).map((p) => p.id));
  const vraie = ids.find((id) => !ia.has(id)) ?? null;
  return { ordre: vraie && ia.has(ids[0]) ? [vraie, ...ids.filter((id) => id !== vraie)] : ids, principale: vraie };
}

/** Enregistre l'ordre des photos d'un article ; la première devient la principale. */
export async function savePhotoOrder(itemId: string, orderedPhotoIds: string[]): Promise<PhotoActionResult> {
  const supabase = await client();
  const { ordre, principale } = await vraieEnPremier(supabase, orderedPhotoIds);
  for (const [i, id] of ordre.entries()) {
    const { error } = await supabase.from("photos").update({ sort_order: i }).eq("id", id).eq("item_id", itemId);
    if (error) return { error: "Ordre non enregistré, réessayez." };
  }
  await supabase.from("items").update({ main_photo_id: principale }).eq("id", itemId);
  refresh();
  return {};
}

/** Ajoute des photos « à trier » à la fin d'un article. */
export async function attachPhotos(itemId: string, photoIds: string[]): Promise<PhotoActionResult> {
  if (photoIds.length === 0) return {};
  const supabase = await client();
  const { data: current } = await supabase.from("photos").select("id").eq("item_id", itemId).neq("state", "corbeille").order("sort_order");
  const start = current?.length ?? 0;
  for (const [i, id] of photoIds.entries()) {
    const { error } = await supabase
      .from("photos")
      .update({ item_id: itemId, state: "attribuee", sort_order: start + i, trashed_at: null, trash_reason: null })
      .eq("id", id);
    if (error) return { error: "Photos non ajoutées, réessayez." };
  }
  if (start === 0) await supabase.from("items").update({ main_photo_id: photoIds[0] }).eq("id", itemId);
  refresh();
  return {};
}

/** Retire une photo de l'article : elle repart dans « Photos à trier » (ou à la corbeille). */
export async function detachPhoto(itemId: string, photoId: string, toTrash = false): Promise<PhotoActionResult> {
  const supabase = await client();
  const { error } = await supabase
    .from("photos")
    .update(
      toTrash
        ? { item_id: null, state: "corbeille", sort_order: null, trashed_at: new Date().toISOString(), trash_reason: "retirée de l’article" }
        : { item_id: null, state: "a_trier", sort_order: null },
    )
    .eq("id", photoId)
    .eq("item_id", itemId);
  if (error) return { error: "Photo non retirée, réessayez." };
  const { data: rest } = await supabase.from("photos").select("id").eq("item_id", itemId).neq("state", "corbeille").order("sort_order");
  return savePhotoOrder(itemId, (rest ?? []).map((p) => p.id));
}

/** Sort une photo de la corbeille : elle repart « à trier ». */
export async function restorePhoto(photoId: string): Promise<PhotoActionResult> {
  const supabase = await client();
  const { error } = await supabase
    .from("photos")
    .update({ state: "a_trier", trashed_at: null, trash_reason: null, item_id: null })
    .eq("id", photoId);
  if (error) return { error: "Photo non restaurée." };
  refresh();
  return {};
}

/**
 * Jeter une photo depuis la modification de l'article ou « À publier » :
 * elle part à la corbeille (rien n'est effacé), et sa place est renvoyée
 * pour pouvoir annuler. Si c'était la principale, la suivante le devient.
 */
export async function trashItemPhoto(itemId: string, photoId: string): Promise<PhotoActionResult & { position?: number }> {
  const supabase = await client();
  const { data: list } = await supabase.from("photos").select("id").eq("item_id", itemId).neq("state", "corbeille").order("sort_order");
  const position = Math.max(0, (list ?? []).findIndex((p) => p.id === photoId));
  const r = await detachPhoto(itemId, photoId, true);
  return r.error ? r : { position };
}

/** Annule « jeter » : la photo revient à sa place dans l'article. */
export async function undoTrashItemPhoto(itemId: string, photoId: string, position: number): Promise<PhotoActionResult> {
  const supabase = await client();
  const { error } = await supabase
    .from("photos")
    .update({ item_id: itemId, state: "attribuee", trashed_at: null, trash_reason: null })
    .eq("id", photoId);
  if (error) return { error: "Photo non remise, réessayez." };
  const { data: rest } = await supabase.from("photos").select("id").eq("item_id", itemId).neq("state", "corbeille").neq("id", photoId).order("sort_order");
  const ids = (rest ?? []).map((p) => p.id);
  ids.splice(Math.min(Math.max(0, position), ids.length), 0, photoId);
  return savePhotoOrder(itemId, ids);
}

/** Met une photo en premier : elle devient la photo principale de l'annonce. */
export async function makeMainPhoto(itemId: string, photoId: string): Promise<PhotoActionResult> {
  const supabase = await client();
  const { data: list } = await supabase.from("photos").select("id").eq("item_id", itemId).neq("state", "corbeille").order("sort_order");
  const ids = (list ?? []).map((p) => p.id).filter((id) => id !== photoId);
  return savePhotoOrder(itemId, [photoId, ...ids]);
}

/** Photos d'un article (liens signés), pour les modifier depuis « À publier ». */
export async function loadItemPhotos(code: string): Promise<{ itemId: string; photos: ItemPhoto[] } | null> {
  const data = await getItemByCode(code);
  if (!data?.item) return null;
  return { itemId: data.item.id, photos: data.photos };
}

/** Jette plusieurs photos d'un coup, à la corbeille. `avant` : l'ordre d'avant, pour annuler. Une image IA ne reste jamais seule. */
export async function jeterPhotos(itemId: string, photoIds: string[]): Promise<PhotoActionResult & { avant?: string[] }> {
  const supabase = await client();
  const { data: photos, error: lecture } = await supabase.from("photos").select("id, retouch").eq("item_id", itemId).neq("state", "corbeille").order("sort_order");
  if (lecture) return { error: "Photos non jetées, réessayez." };
  const jetees = new Set(photos.filter((p) => photoIds.includes(p.id)).map((p) => p.id));
  if (!jetees.size) return { error: "Ces photos ne sont plus dans cet article. Rechargez la page." };
  const restent = photos.filter((p) => !jetees.has(p.id));
  if (restent.length && restent.every((p) => isMannequin(p.retouch))) return { error: "Gardez au moins une vraie photo : Vinted demande des photos prises par vous." };
  const { error } = await supabase
    .from("photos")
    .update({ item_id: null, state: "corbeille", sort_order: null, trashed_at: new Date().toISOString(), trash_reason: "retirée de l’article" })
    .in("id", [...jetees])
    .eq("item_id", itemId);
  if (error) return { error: "Photos non jetées, réessayez." };
  const r = await savePhotoOrder(itemId, restent.map((p) => p.id));
  return r.error ? r : { avant: photos.map((p) => p.id) };
}

/** Annule « jeter » : les photos sortent de la corbeille et retrouvent leur place. Ce qui a été ajouté depuis reste à la fin. */
export async function remettrePhotos(itemId: string, photoIds: string[], avant: string[]): Promise<PhotoActionResult> {
  const supabase = await client();
  // Seulement celles qui sont encore à la corbeille : une photo rangée ailleurs depuis n'est pas reprise.
  const { error } = await supabase
    .from("photos")
    .update({ item_id: itemId, state: "attribuee", trashed_at: null, trash_reason: null })
    .in("id", photoIds)
    .eq("state", "corbeille")
    .is("item_id", null);
  if (error) return { error: "Photos non remises, réessayez." };
  const { data } = await supabase.from("photos").select("id").eq("item_id", itemId).neq("state", "corbeille").order("sort_order");
  const ids = (data ?? []).map((p) => p.id);
  return savePhotoOrder(itemId, [...avant.filter((id) => ids.includes(id)), ...ids.filter((id) => !avant.includes(id))]);
}
