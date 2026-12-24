import { createClient } from "@/lib/supabase/client";
import { cheminDecoupe } from "./chemin";
import { tentees } from "./tentees";
import type { Demande, Reponse } from "./detourage.worker";

/** Détourage dans le navigateur : la photo ne part nulle part ailleurs que dans votre propre stockage. */

let fil: Worker | null = null;
let suivant = 1;
const attente = new Map<number, (r: Reponse) => void>();

function worker(): Worker {
  if (fil) return fil;
  fil = new Worker(new URL("./detourage.worker.ts", import.meta.url), { type: "module" });
  fil.onmessage = (e: MessageEvent<Reponse>) => {
    attente.get(e.data.id)?.(e.data);
    attente.delete(e.data.id);
  };
  fil.onerror = () => {
    for (const [id, f] of attente) f({ id, erreur: "illisible" });
    attente.clear();
    fil?.terminate();
    fil = null;
  };
  return fil;
}

/** L'iPhone ne sait pas créer une image WebP transparente : le détourage attend alors l'ordinateur. */
export async function saitDetourer(): Promise<boolean> {
  if (typeof OffscreenCanvas === "undefined" || typeof Worker === "undefined") return false;
  const c = new OffscreenCanvas(1, 1);
  c.getContext("2d");
  return (await c.convertToBlob({ type: "image/webp" }).catch(() => null))?.type === "image/webp";
}

export function detourer(photo: Blob): Promise<Reponse> {
  const id = suivant++;
  return new Promise((ok) => {
    attente.set(id, ok);
    worker().postMessage({ id, photo } satisfies Demande);
  });
}

async function ranger(displayPath: string, image: Blob): Promise<boolean> {
  const { error } = await createClient()
    .storage.from("photos")
    .upload(cheminDecoupe(displayPath), image, { upsert: true, contentType: image.type || "image/webp", cacheControl: "31536000" });
  return !error;
}

/**
 * Détoure la photo principale et range le résultat. Si rien de net ne ressort,
 * la photo entière est rangée à la place : on n'essaie pas indéfiniment.
 */
export async function detourerEtRanger(photo: { displayPath: string; url: string }): Promise<boolean> {
  const blob = await fetch(photo.url).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
  if (!blob) return false;
  const r = await detourer(blob);
  if (r.decoupe) return ranger(photo.displayPath, r.decoupe);
  return r.erreur === "rien" ? ranger(photo.displayPath, blob) : false;
}

/** « Garder la photo entière » : la photo telle quelle prend la place de la découpe. */
export async function garderEntiere(photo: { displayPath: string; url: string }): Promise<boolean> {
  const blob = await fetch(photo.url).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
  return blob ? ranger(photo.displayPath, blob) : false;
}

/** Après une rotation (ou à la demande), l'ancienne découpe est jetée : elle sera refaite. */
export async function oublierDecoupe(displayPath: string): Promise<void> {
  tentees.delete(displayPath);
  await createClient().storage.from("photos").remove([cheminDecoupe(displayPath)]);
}
