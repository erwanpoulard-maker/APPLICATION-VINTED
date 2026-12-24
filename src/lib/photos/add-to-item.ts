"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { activeAccountId } from "@/lib/supabase/active-account";
import type { Database } from "@/lib/supabase/database.types";
import { makeVersions, photoExtension } from "./decode";
import { uploadWithRetry } from "./commit";
import { resolveTakenAt } from "./exif-date";
import { readRawExif, sha256Hex } from "./exif-read";

/**
 * Ajout de photos sur le moment, depuis la fiche d'un article : même
 * traitement que l'import (HEIC lu, versions réduites sans GPS, envoi en
 * ligne), sans séance ni regroupement. Renvoie les photos prêtes à
 * rattacher à l'article (à la suite des autres).
 * Une photo déjà en ligne (même empreinte) n'est pas renvoyée : on la réutilise.
 */
export async function uploadPhotosForItem(
  supabase: SupabaseClient<Database>,
  itemId: string,
  files: File[],
  onProgress?: (done: number, total: number) => void,
  /** Empreintes refusées (captures Temu du produit) : elles ne vont jamais dans une annonce. */
  refused: ReadonlySet<string> = new Set(),
): Promise<{ photoIds: string[]; skipped: string[] }> {
  const accountId = await activeAccountId(supabase);
  if (!accountId) throw new Error("Compte introuvable : reconnectez-vous.");

  const photoIds: string[] = [];
  const skipped: string[] = [];
  for (const [i, file] of files.entries()) {
    onProgress?.(i, files.length);
    const buffer = await file.arrayBuffer();
    const sha = await sha256Hex(buffer);
    if (refused.has(sha)) {
      skipped.push(`${file.name} (capture Temu)`);
      continue;
    }
    const { data: known } = await supabase.from("photos").select("id, item_id, state").eq("original_sha256", sha).maybeSingle();
    if (known) {
      // Déjà dans cet article : rien à faire. Dans un autre article : on ne la vole pas.
      if (known.item_id === itemId && known.state !== "corbeille") skipped.push(`${file.name} (déjà sur cet article)`);
      else if (known.item_id && known.state !== "corbeille") skipped.push(`${file.name} (déjà sur un autre article)`);
      else photoIds.push(known.id);
      continue;
    }
    const exif = await readRawExif(buffer);
    const date = resolveTakenAt(exif);
    let versions;
    try {
      versions = await makeVersions(file);
    } catch {
      skipped.push(`${file.name} (format illisible)`);
      continue;
    }
    const photoId = crypto.randomUUID();
    const displayPath = `${accountId}/${photoId}/display.${photoExtension(versions.display)}`;
    const thumbPath = `${accountId}/${photoId}/thumb.${photoExtension(versions.thumb)}`;
    for (const [path, blob] of [
      [displayPath, versions.display],
      [thumbPath, versions.thumb],
    ] as const) {
      if (await uploadWithRetry(supabase, path, blob)) throw new Error(`Envoi de ${file.name} impossible. Vérifiez votre connexion.`);
    }
    const { error } = await supabase.from("photos").insert({
      id: photoId,
      account_id: accountId,
      state: "a_trier",
      original_filename: file.name,
      original_bytes: file.size,
      original_sha256: sha,
      width: versions.width,
      height: versions.height,
      taken_at: date.takenAt,
      taken_at_source: date.source,
      date_status: date.status,
      // Jamais de GPS : seules les dates et l'appareil sont conservés (voir exif-read.ts).
      exif_raw: { ...exif },
      display_path: displayPath,
      display_bytes: versions.display.size,
      thumb_path: thumbPath,
      thumb_bytes: versions.thumb.size,
    });
    if (error) throw new Error(`Enregistrement de ${file.name} impossible.`);
    photoIds.push(photoId);
  }
  onProgress?.(files.length, files.length);
  return { photoIds, skipped };
}
