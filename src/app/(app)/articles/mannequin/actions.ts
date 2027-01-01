"use server";

import { refresh } from "next/cache";
import { ajouterMannequin, contexteMannequin, jeterMannequin, MANNEQUIN_NOT_READY, type Contexte } from "@/lib/data/mannequin";

const ID = /^[0-9a-f-]{36}$/i;

async function agir(itemId: string, geste: (c: Contexte, id: string) => Promise<{ error?: string }>): Promise<{ error?: string }> {
  const c = await contexteMannequin();
  if (!c) return { error: "Reconnectez-vous." };
  if (typeof itemId !== "string" || !ID.test(itemId)) return { error: "Article inconnu." };
  const r = await geste(c, itemId);
  refresh();
  return r;
}

export const ajouter = async (itemId: string) => agir(itemId, ajouterMannequin);
export const jeter = async (itemId: string) => agir(itemId, jeterMannequin);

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
