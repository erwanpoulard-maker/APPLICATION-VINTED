"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/lib/supabase/database.types";
import { analyze, defaultSettings, downscale, render, type Pixels, type RetouchAnalysis, type RetouchSettings } from "./retouch";

/**
 * Le navigateur décode l'image, retouch.ts calcule, le navigateur réencode.
 * Les fichiers retouchés vont à côté de l'original, qui n'est jamais réécrit :
 *   compte/photo/display.webp      → original (jamais touché)
 *   compte/photo/retouche.webp     → version retouchée
 *   compte/photo/retouche-thumb.webp
 */

export function retouchPaths(displayPath: string): { display: string; thumb: string } {
  const dir = displayPath.slice(0, displayPath.lastIndexOf("/"));
  return { display: `${dir}/retouche.webp`, thumb: `${dir}/retouche-thumb.webp` };
}

export async function blobToPixels(blob: Blob): Promise<Pixels> {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Canvas indisponible");
    ctx.drawImage(bitmap, 0, 0);
    const img = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    return { width: img.width, height: img.height, data: img.data };
  } finally {
    bitmap.close();
  }
}

export function pixelsToCanvas(p: Pixels, canvas: HTMLCanvasElement = document.createElement("canvas")): HTMLCanvasElement {
  canvas.width = p.width;
  canvas.height = p.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponible");
  ctx.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0);
  return canvas;
}

async function toWebp(p: Pixels, quality: number): Promise<Blob> {
  const canvas = pixelsToCanvas(p);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", quality));
  if (!blob || blob.type !== "image/webp") throw new Error("Ce navigateur ne sait pas créer d’images WebP : utilisez Chrome ou Edge.");
  return blob;
}

/** Fichiers prêts à envoyer : grande version (même qualité que l'original) et vignette. */
export async function encodeRetouched(out: Pixels): Promise<{ display: Blob; thumb: Blob }> {
  return { display: await toWebp(out, 0.85), thumb: await toWebp(downscale(out, 400), 0.78) };
}

/** Retouche automatique d'une photo (import, ou « appliquer à toutes »). */
export async function autoRetouch(
  original: Blob,
  base?: Partial<RetouchSettings>,
): Promise<{ display: Blob; thumb: Blob; settings: RetouchSettings; analysis: RetouchAnalysis }> {
  const src = await blobToPixels(original);
  const analysis = analyze(src);
  // Les interrupteurs choisis sont repris, mais l'angle est celui de chaque photo.
  const settings: RetouchSettings = { ...defaultSettings(analysis), ...base, angle: null };
  if (!analysis.garmentFound) {
    settings.crop = false;
    settings.background = false;
  }
  const files = await encodeRetouched(render(src, analysis, settings));
  return { ...files, settings, analysis };
}

type Client = SupabaseClient<Database>;

/** Envoie la version retouchée à côté de l'original et note ses réglages. */
export async function saveRetouch(
  supabase: Client,
  photo: { id: string; displayPath: string },
  files: { display: Blob; thumb: Blob },
  settings: RetouchSettings,
): Promise<{ error?: string }> {
  const paths = retouchPaths(photo.displayPath);
  for (const [path, blob] of [
    [paths.display, files.display],
    [paths.thumb, files.thumb],
  ] as const) {
    const { error } = await supabase.storage.from("photos").upload(path, blob, { upsert: true, contentType: "image/webp", cacheControl: "0" });
    if (error) return { error: "La photo retouchée n’a pas pu être envoyée. Réessayez." };
  }
  const { error } = await supabase
    .from("photos")
    .update({ retouch: { ...settings, at: new Date().toISOString() } as unknown as Json })
    .eq("id", photo.id);
  if (error) {
    return {
      error: /retouch/.test(error.message)
        ? "Il manque une petite mise à jour de la base : lancez ajout-retouche.sql dans Supabase (voir le message de Claude)."
        : "Réglages non enregistrés. Réessayez.",
    };
  }
  return {};
}

/** Revient à l'original : les fichiers retouchés sont supprimés. */
export async function dropRetouch(supabase: Client, photo: { id: string; displayPath: string }): Promise<{ error?: string }> {
  const { error } = await supabase.from("photos").update({ retouch: null }).eq("id", photo.id);
  if (error) return { error: "Retour à l’original impossible. Réessayez." };
  const paths = retouchPaths(photo.displayPath);
  await supabase.storage.from("photos").remove([paths.display, paths.thumb]);
  return {};
}

/**
 * « Garder l'original » : la retouche n'est plus proposée pour cette photo.
 * Une éventuelle version retouchée est supprimée, l'original ne bouge pas.
 */
export async function declineRetouch(supabase: Client, photo: { id: string; displayPath: string }): Promise<{ error?: string }> {
  const { error } = await supabase
    .from("photos")
    .update({ retouch: { declined: true, at: new Date().toISOString() } })
    .eq("id", photo.id);
  if (error) return { error: "Choix non enregistré. Réessayez." };
  const paths = retouchPaths(photo.displayPath);
  await supabase.storage.from("photos").remove([paths.display, paths.thumb]);
  return {};
}
