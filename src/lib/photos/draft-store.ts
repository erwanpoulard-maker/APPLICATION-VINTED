"use client";

import { createClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import type { PhotoVersions } from "./decode";
import type { RawExifDates, ResolvedDate } from "./exif-date";
import type { GroupingState } from "./group-edit";

/**
 * Séance d'import en cours, gardée sur le PC (IndexedDB du navigateur).
 *
 * Tant que la séance n'est pas envoyée, rien n'est en ligne : sans cette
 * sauvegarde, fermer ou recharger l'onglet faisait tout perdre. On garde les
 * versions réduites (≈ 400 Ko par photo), jamais les originaux, et la
 * sauvegarde est effacée dès que l'envoi a réussi.
 */

export interface DraftPhoto {
  id: string;
  name: string;
  bytes: number;
  date: ResolvedDate;
  model?: string;
  exif: RawExifDates;
  versions?: PhotoVersions;
  error?: string;
}

export interface ImportDraft {
  savedAt: string;
  photos: DraftPhoto[];
  grouping: GroupingState;
  expected: string;
  defaultBrand: string;
  /** L'analyse visuelle était terminée : inutile de la relancer à la reprise. */
  visionDone: boolean;
}

const DB = "pli-import";
const STORE = "seance";
/** Clé d'avant la création de comptes : une séance déjà commencée se reprend encore. */
const OLD_KEY = "en-cours";

/** Une séance par personne : deux comptes sur le même ordinateur ne voient pas les photos l'un de l'autre. */
async function draftKey(): Promise<string> {
  if (!isSupabaseConfigured) return OLD_KEY;
  const { data } = await createClient().auth.getSession();
  return data.session ? `${OLD_KEY}:${data.session.user.id}` : OLD_KEY;
}

function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => {
      db.close();
      resolve(req.result ?? null);
    };
    tx.onerror = tx.onabort = () => {
      db.close();
      resolve(null);
    };
  });
}

export async function loadDraft(): Promise<ImportDraft | null> {
  const read = (key: string) => run<ImportDraft | undefined>("readonly", (s) => s.get(key) as IDBRequest<ImportDraft | undefined>);
  const draft = (await read(await draftKey())) ?? (await read(OLD_KEY));
  return draft && draft.photos?.length ? draft : null;
}

/** Retourne false si le navigateur a refusé (place insuffisante, navigation privée). */
export async function saveDraft(draft: ImportDraft): Promise<boolean> {
  const key = await draftKey();
  const ok = await run("readwrite", (s) => s.put(draft, key));
  if (ok !== null && key !== OLD_KEY) await run("readwrite", (s) => s.delete(OLD_KEY));
  return ok !== null;
}

export async function clearDraft(): Promise<void> {
  const key = await draftKey();
  await run("readwrite", (s) => s.delete(key));
  await run("readwrite", (s) => s.delete(OLD_KEY));
}
