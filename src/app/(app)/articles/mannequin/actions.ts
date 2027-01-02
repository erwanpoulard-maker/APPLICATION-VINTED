"use server";

import { refresh } from "next/cache";
import { ajouterMannequin, contexteMannequin, demanderMannequin, jeterMannequin, MANNEQUIN_NOT_READY, noterDemandes, prendreDemandes, regarderPhotos, type Contexte } from "@/lib/data/mannequin";

const ID = /^[0-9a-f-]{36}$/i;

async function agir(itemId: string, apercuId: string, geste: (c: Contexte, id: string, apercuId: string) => Promise<{ error?: string }>): Promise<{ error?: string }> {
  const c = await contexteMannequin();
  if (!c) return { error: "Reconnectez-vous." };
  if (![itemId, apercuId].every((id) => typeof id === "string" && ID.test(id))) return { error: "Article inconnu." };
  const r = await geste(c, itemId, apercuId);
  refresh();
  return r;
}

export const ajouter = async (itemId: string, apercuId: string) => agir(itemId, apercuId, ajouterMannequin);
export const jeter = async (itemId: string, apercuId: string) => agir(itemId, apercuId, jeterMannequin);

/** Douze articles au plus par appel. */
export async function regarder(itemIds: string[]): Promise<Record<string, { avant: string | null; arriere: string | null }>> {
  const ids = Array.isArray(itemIds) ? itemIds.filter((id) => typeof id === "string" && ID.test(id)).slice(0, 12) : [];
  const c = ids.length ? await contexteMannequin() : null;
  return c ? regarderPhotos(c, ids) : {};
}

/** Enregistré tel qu'il est écrit : aucune correction, aucun ajout. */
export async function enregistrerPrompt(prompt: string): Promise<{ error?: string }> {
  if (typeof prompt !== "string" || !prompt.trim()) return { error: "Écrivez votre prompt." };
  if (prompt.length > 8000) return { error: "Prompt trop long (8 000 caractères au plus)." };
  const c = await contexteMannequin();
  if (!c) return { error: "Reconnectez-vous." };
  const { error } = await c.supabase.from("account_settings").update({ mannequin_prompt: prompt }).eq("account_id", c.accountId);
  if (error) return { error: MANNEQUIN_NOT_READY };
  refresh();
  return {};
}

const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((id): id is string => typeof id === "string" && ID.test(id)).slice(0, 100) : []);

/** Le téléphone demande, le PC fera. */
export async function demander(liste: { id: string; photos: string[] }[]): Promise<{ error?: string }> {
  const propre = (Array.isArray(liste) ? liste : []).slice(0, 100).flatMap((d) => (ids([d?.id]).length ? [{ id: d.id, photos: ids(d.photos) }] : []));
  const c = await contexteMannequin();
  if (!c) return { error: "Reconnectez-vous." };
  if (!propre.length) return { error: "Choisissez au moins un article." };
  const r = await demanderMannequin(c, propre);
  refresh();
  return r;
}

export async function prendre(): ReturnType<typeof prendreDemandes> {
  const c = await contexteMannequin();
  return c ? prendreDemandes(c) : { objets: [], prompt: "" };
}

export async function noter(itemIds: string[], fin: "rate" | "attente" | "oublier"): Promise<void> {
  const c = await contexteMannequin();
  if (!c || !["rate", "attente", "oublier"].includes(fin)) return;
  await noterDemandes(c, ids(itemIds), fin);
  refresh();
}
