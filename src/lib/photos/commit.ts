"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { activeAccountId } from "@/lib/supabase/active-account";
import { colonneAbsente } from "@/lib/supabase/colonnes";
import type { Database, TablesInsert } from "@/lib/supabase/database.types";
import { photoExtension, type PhotoVersions } from "./decode";
import type { ResolvedDate, RawExifDates } from "./exif-date";
import type { EditableGroup } from "./group-edit";
import { garmentTitle } from "@/lib/vision/garment-text";
import { ensureCategory } from "@/lib/catalog/ensure";
import { matchSize } from "@/lib/catalog/vinted";
import { splitColors } from "@/lib/catalog/attributes";

/**
 * Validation d'une séance : envoi des photos et création des articles.
 *
 * Tout se fait au nom de l'utilisateur connecté (règles RLS), vêtement par
 * vêtement, pour pouvoir reprendre après une coupure sans doublon :
 * - une photo déjà envoyée (même empreinte SHA-256) est réutilisée ;
 * - un vêtement dont toutes les photos sont déjà rattachées au même article
 *   n'en recrée pas un second ;
 * - une photo d'un article d'avant cette séance n'en bouge pas sans qu'on l'ait demandé.
 * Les photos à la corbeille ne sont pas envoyées : elles restent sur le PC.
 */

type Client = SupabaseClient<Database>;
type PhotoInsert = Database["public"]["Tables"]["photos"]["Insert"];

export interface CommitPhoto {
  id: string; // SHA-256
  name: string;
  bytes: number;
  date: ResolvedDate;
  exif: RawExifDates;
  versions?: PhotoVersions;
}

export interface CommitTarget {
  group: EditableGroup;
  /** Article existant (saisi avant la séance) ou null pour en créer un. */
  itemId: string | null;
}

export interface CommittedItem {
  itemId: string;
  code: string;
  numero: string | null;
  title: string | null;
  photoCount: number;
  /** Né de cette séance, même si une coupure a arrêté le premier envoi. Faux : un article d'avant a reçu ces photos. */
  created: boolean;
}

export interface CommitResult {
  items: CommittedItem[];
}

export class CommitError extends Error {}

export async function commitSession(
  supabase: Client,
  input: {
    photos: Map<string, CommitPhoto>;
    targets: CommitTarget[];
    /** Clé du catalogue Vinted probable pour ce vêtement (ex. f.vet.maillots.une_piece). */
    categoryKeyFor: (group: EditableGroup) => string | null;
    onProgress?: (done: number, total: number, label: string) => void;
    /** Retouche douce automatique de chaque nouvelle photo (l'original est aussi envoyé, intact). */
    retouch?: (display: Blob, photo: { id: string; displayPath: string }) => Promise<void>;
  },
): Promise<CommitResult> {
  const accountId = await activeAccountId(supabase);
  if (!accountId) throw new CommitError("Compte introuvable : reconnectez-vous.");

  const allIds = input.targets.flatMap((t) => t.group.photoIds);
  const batchKey = await batchKeyOf(allIds);
  const { data: imp, error: impError } = await supabase
    .from("photo_imports")
    .upsert({ account_id: accountId, client_batch_key: batchKey, file_count: allIds.length, status: "en_cours" }, { onConflict: "account_id,client_batch_key" })
    .select("id")
    .single();
  if (impError || !imp) throw new CommitError("Impossible de démarrer l’envoi. Vérifiez votre connexion.");

  // Photos déjà en ligne (reprise ou ré-import) : on ne les renvoie pas.
  const existing = new Map<string, { id: string; item_id: string | null; avant?: boolean }>();
  for (let i = 0; i < allIds.length; i += 100) {
    const { data } = await supabase
      .from("photos")
      .select("id, item_id, original_sha256, import_id")
      .in("original_sha256", allIds.slice(i, i + 100));
    for (const row of data ?? []) existing.set(row.original_sha256, { id: row.id, item_id: row.item_id, avant: row.import_id !== imp.id });
  }
  // Un article supprimé ne retient pas ses photos : ré-importées, elles refont un article.
  const lies = [...new Set([...existing.values()].flatMap((p) => p.item_id ?? []))];
  const { data: supprimes } = lies.length ? await supabase.from("items").select("id").in("id", lies).not("deleted_at", "is", null) : { data: [] };
  const articleDe = (sha: string) => {
    const id = existing.get(sha)?.item_id ?? null;
    return supprimes?.some((s) => s.id === id) ? null : id;
  };

  let done = 0;
  const total = allIds.length;
  // Vue vue par l'IA (dos, étiquette…) : sert à signaler les photos manquantes.
  // Tant que la base n'a pas la colonne, on envoie sans.
  const viewOf = new Map<string, string>();
  for (const t of input.targets) for (const [sha, v] of Object.entries(t.group.views ?? {})) viewOf.set(sha, v);
  let viewColumn = true;
  const ensurePhoto = async (sha: string): Promise<string> => {
    const known = existing.get(sha);
    if (known) return known.id;
    const p = input.photos.get(sha);
    if (!p?.versions) throw new CommitError(`La photo ${p?.name ?? sha.slice(0, 8)} n’a pas pu être préparée.`);
    const photoId = crypto.randomUUID();
    // WebP sur PC, JPEG depuis un iPhone (Safari ne crée pas de WebP).
    const displayPath = `${accountId}/${photoId}/display.${photoExtension(p.versions.display)}`;
    const thumbPath = `${accountId}/${photoId}/thumb.${photoExtension(p.versions.thumb)}`;
    for (const [path, blob] of [
      [displayPath, p.versions.display],
      [thumbPath, p.versions.thumb],
    ] as const) {
      const error = await uploadWithRetry(supabase, path, blob);
      if (error) throw new CommitError(`L’envoi s’est arrêté à la photo ${p.name}. Vérifiez votre connexion, puis appuyez de nouveau sur le bouton : celles déjà envoyées ne repartent pas.`, { cause: error });
    }
    const row: PhotoInsert = {
      id: photoId,
      account_id: accountId,
      import_id: imp.id,
      state: "a_trier",
      original_filename: p.name,
      original_bytes: p.bytes,
      original_sha256: sha,
      width: p.versions.width,
      height: p.versions.height,
      taken_at: p.date.takenAt,
      taken_at_source: p.date.source,
      date_status: p.date.status,
      // Jamais de GPS : seules les dates et l'appareil sont conservés (voir exif-read.ts).
      exif_raw: { ...p.exif },
      display_path: displayPath,
      display_bytes: p.versions.display.size,
      thumb_path: thumbPath,
      thumb_bytes: p.versions.thumb.size,
    };
    let { error } = await supabase.from("photos").insert(viewColumn ? { ...row, view: viewOf.get(sha) ?? null } : row);
    if (error && viewColumn && colonneAbsente(error)) {
      viewColumn = false;
      ({ error } = await supabase.from("photos").insert(row));
    }
    if (error) throw new CommitError(`Enregistrement de ${p.name} impossible.`);
    existing.set(sha, { id: photoId, item_id: null });
    // Une retouche ratée ne bloque jamais l'import : la photo reste en original.
    if (input.retouch) await input.retouch(p.versions.display, { id: photoId, displayPath }).catch(() => undefined);
    return photoId;
  };

  const items: CommittedItem[] = [];
  for (const [n, target] of input.targets.entries()) {
    const { group } = target;
    const label = `Vêtement ${n + 1} sur ${input.targets.length}`;
    for (const sha of group.photoIds) {
      await ensurePhoto(sha);
      input.onProgress?.(++done, total, label);
    }

    // Reprise : toutes les photos déjà sur le même article → rien à recréer. Même chose
    // si une partie vient d'un article d'avant : les nouvelles rejoignent celui qui en a le plus.
    const dAvant = (sha: string) => (existing.get(sha)?.avant ? articleDe(sha) : null);
    const previous = new Set(group.photoIds.map(articleDe));
    const avant = group.photoIds.flatMap((sha) => dAvant(sha) ?? []);
    const combien = (id: string) => avant.filter((x) => x === id).length;
    const alreadyOn = previous.size === 1 ? [...previous][0] : (avant.sort((a, b) => combien(b) - combien(a))[0] ?? null);
    let itemId = target.itemId ?? alreadyOn;
    const existait = itemId !== null;

    if (!itemId) {
      const info = group.info;
      let brandId: string | null = null;
      if (info?.brand) {
        const { data: brand } = await supabase
          .from("brands")
          .upsert({ account_id: accountId, name: info.brand, normalized: info.brand.toLowerCase() }, { onConflict: "account_id,normalized" })
          .select("id")
          .single();
        brandId = brand?.id ?? null;
      }
      const categoryKey = input.categoryKeyFor(group);
      const categoryId = categoryKey ? await ensureCategory(supabase, accountId, categoryKey) : null;
      const title = info?.title?.trim() || garmentTitle(info) || `Vêtement du ${new Date().toLocaleDateString("fr-FR")}`;
      const sizeLabel = matchSize(categoryKey, info?.size);
      const fiche: TablesInsert<"items"> = {
        account_id: accountId,
        status: "brouillon",
        // Son choix de vendeur : « Très bon état » par défaut, il le change article par article.
        condition: "tres_bon",
        title,
        // La description reste automatique : elle reprendra les mesures saisies plus tard.
        presentation: info?.details ?? null,
        brand_id: brandId,
        category_id: categoryId,
        // « M » lu sur l'étiquette → « M / 38 / 10 » comme sur Vinted.
        size_label: sizeLabel,
        color: info?.color ? splitColors(info.color).join(", ") || info.color : null,
        material: info?.material ?? null,
        notes: info?.distinctive ? `Repéré sur les photos : ${info.distinctive}` : null,
      };
      const creer = (values: TablesInsert<"items">) => supabase.from("items").insert(values).select("id").single();
      let { data: item, error } = await creer(group.numero ? { ...fiche, numero: group.numero } : fiche);
      // Base sans la case « numero » : l'article est créé quand même, son numéro se tapera plus tard.
      if (group.numero && colonneAbsente(error)) ({ data: item, error } = await creer(fiche));
      if (error || !item) throw new CommitError(`${label} : l’article n’a pas pu être créé.`);
      itemId = item.id;
      if (info?.defects.length) {
        await supabase.from("item_defects").insert(info.defects.map((description) => ({ item_id: itemId!, description })));
      }
    }

    // Séance relancée : l'article existe déjà, il prend le numéro tapé entre-temps.
    if (existait && !target.itemId && group.numero) await supabase.from("items").update({ numero: group.numero }).eq("id", itemId);

    const siennes = target.itemId ? group.photoIds : group.photoIds.filter((sha) => [null, itemId].includes(dAvant(sha)));
    const photoIds = siennes.map((sha) => existing.get(sha)!.id);
    const quittes = new Set(siennes.flatMap((sha) => existing.get(sha)!.item_id ?? []));
    quittes.delete(itemId);

    // Article déjà enregistré avec des photos : les nouvelles s'ajoutent à la
    // fin, sa photo principale ne change pas.
    const { data: already } = await supabase.from("photos").select("id").eq("item_id", itemId).neq("state", "corbeille");
    const others = (already ?? []).filter((p) => !photoIds.includes(p.id));
    const offset = others.length;

    // Rattachement dans l'ordre choisi ; la première photo est la principale.
    for (const [i, photoId] of photoIds.entries()) {
      const patch = { item_id: itemId, state: "attribuee" as const, sort_order: offset + i };
      const sha = siennes[i];
      let { error } = await supabase.from("photos").update(viewColumn && viewOf.has(sha) ? { ...patch, view: viewOf.get(sha)! } : patch).eq("id", photoId);
      if (error && viewColumn && colonneAbsente(error)) {
        viewColumn = false;
        ({ error } = await supabase.from("photos").update(patch).eq("id", photoId));
      }
      if (error) throw new CommitError(`${label} : photos non rattachées.`);
    }
    const { data: item } = await supabase
      .from("items")
      .update(offset === 0 ? { main_photo_id: photoIds[0] } : {})
      .eq("id", itemId)
      .select("id, code, title")
      .single();
    for (const sha of siennes) existing.set(sha, { id: existing.get(sha)!.id, item_id: itemId });
    // L'article que ces photos quittent n'en montre plus aucune : sa photo principale devient la première qui lui reste.
    for (const quitte of quittes) {
      const { data: reste } = await supabase.from("photos").select("id").eq("item_id", quitte).neq("state", "corbeille").order("sort_order").limit(1);
      await supabase.from("items").update({ main_photo_id: reste?.[0]?.id ?? null }).eq("id", quitte).in("main_photo_id", photoIds);
    }
    items.push({ itemId, code: item?.code ?? "", numero: target.itemId ? null : (group.numero ?? null), title: item?.title ?? null, photoCount: photoIds.length, created: !target.itemId && !avant.length });
  }

  await supabase.from("photo_imports").update({ status: "termine", processed_count: done, finished_at: new Date().toISOString() }).eq("id", imp.id);
  return { items };
}

async function batchKeyOf(ids: string[]): Promise<string> {
  const data = new TextEncoder().encode([...ids].sort().join(","));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Envoi d'un fichier avec deux nouvelles tentatives : sur le réseau mobile,
 * une coupure de quelques secondes ne doit pas arrêter toute la séance.
 * Renvoie le message d'erreur final, ou null si c'est parti.
 */
export async function uploadWithRetry(
  supabase: Client,
  path: string,
  blob: Blob,
  waits: readonly number[] = [1500, 5000],
): Promise<string | null> {
  let last = "";
  for (let attempt = 0; attempt <= waits.length; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, waits[attempt - 1]));
    const { error } = await supabase.storage.from("photos").upload(path, blob, { contentType: blob.type || "image/webp", upsert: true });
    if (!error) return null;
    last = error.message;
  }
  return last || "réseau";
}
