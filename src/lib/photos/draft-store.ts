"use client";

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
const KEY = "en-cours";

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
  const draft = await run<ImportDraft | undefined>("readonly", (s) => s.get(KEY) as IDBRequest<ImportDraft | undefined>);
  return draft && draft.photos?.length ? draft : null;
}

/** Retourne false si le navigateur a refusé (place insuffisante, navigation privée). */
export async function saveDraft(draft: ImportDraft): Promise<boolean> {
  const ok = await run("readwrite", (s) => s.put(draft, KEY));
  return ok !== null;
}

export async function clearDraft(): Promise<void> {
  await run("readwrite", (s) => s.delete(KEY));
}
