import { createClient } from "@/lib/supabase/client";
import type { Json } from "@/lib/supabase/database.types";
import { rotateBlob } from "./decode";
import { oublierDecoupe } from "./detourage/detourer";
import { retouchPaths } from "./retouch-render";
import { retouchState } from "./retouch";

/** Ce qu'il faut savoir d'une photo en ligne pour la tourner. */
export interface StoredPhoto {
  displayPath: string | null;
  thumbPath: string | null;
  /** Fichiers d'origine (liens signés). */
  originalUrl: string | null;
  originalThumbUrl: string | null;
  /** Fichiers affichés : la retouche s'il y en a une, sinon l'original. */
  displayUrl: string | null;
  thumbUrl: string | null;
  retouch: Json | null;
}

/**
 * Tourne une photo déjà en ligne d'un quart de tour (90 = sens des aiguilles
 * d'une montre, 270 = sens inverse). Les fichiers enregistrés sont remplacés
 * par la version tournée : c'est elle qui part vers Vinted. L'original et,
 * s'il y en a une, sa version retouchée tournent ensemble.
 *
 * Les fichiers stockés sont des WebP déjà redressés à l'import (l'orientation
 * EXIF de l'iPhone y est appliquée et n'y est plus inscrite) : un quart de
 * tour ici ne se cumule donc jamais avec celui du navigateur.
 *
 * Renvoie les nouveaux fichiers affichés, pour un aperçu immédiat.
 */
export async function rotateStoredPhoto(
  photo: StoredPhoto,
  degrees: 90 | 270,
): Promise<{ error?: string; display?: Blob; thumb?: Blob }> {
  const supabase = createClient();
  const retouched = retouchState(photo.retouch) === "done" && photo.displayPath ? retouchPaths(photo.displayPath) : null;
  const jobs: { path: string | null; url: string | null; quality: number; shown: "display" | "thumb" | null }[] = [
    { path: photo.displayPath, url: photo.originalUrl ?? (retouched ? null : photo.displayUrl), quality: 0.85, shown: retouched ? null : "display" },
    { path: photo.thumbPath, url: photo.originalThumbUrl ?? (retouched ? null : photo.thumbUrl), quality: 0.8, shown: retouched ? null : "thumb" },
    ...(retouched
      ? [
          { path: retouched.display, url: photo.displayUrl, quality: 0.85, shown: "display" as const },
          { path: retouched.thumb, url: photo.thumbUrl, quality: 0.8, shown: "thumb" as const },
        ]
      : []),
  ];
  // On prépare tout avant d'envoyer quoi que ce soit : pas de photo à moitié tournée.
  const ready: { path: string; blob: Blob; shown: "display" | "thumb" | null }[] = [];
  for (const job of jobs) {
    if (!job.path || !job.url) continue;
    const source = await fetch(job.url, { cache: "no-store" }).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
    if (!source) return { error: "Photo introuvable, rechargez la page." };
    try {
      ready.push({ path: job.path, blob: await rotateBlob(source, degrees, "image/webp", job.quality), shown: job.shown });
    } catch {
      return { error: "Cette photo n’a pas pu être lue pour la tourner. Rechargez la page et réessayez." };
    }
  }
  if (!ready.length) return { error: "Photo introuvable, rechargez la page." };
  for (const r of ready) {
    const { error } = await supabase.storage.from("photos").upload(r.path, r.blob, { upsert: true, contentType: r.blob.type || "image/webp", cacheControl: "0" });
    if (error) return { error: "La photo tournée n’a pas pu être enregistrée. Réessayez." };
  }
  if (photo.displayPath) await oublierDecoupe(photo.displayPath);
  return { display: ready.find((r) => r.shown === "display")?.blob, thumb: ready.find((r) => r.shown === "thumb")?.blob };
}
