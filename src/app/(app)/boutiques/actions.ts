"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export interface ShopFormState {
  error?: string;
  saved?: boolean;
}

const NOT_READY = "La base de Vendia n’a pas encore reçu la mise à jour « boutiques ».";

/** Ouvre une autre boutique : tout Vendia ne montre plus qu'elle (sur le PC et le téléphone). */
export async function switchShop(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const id = String(formData.get("shop") ?? "");
  if (!supabase || !id) return;
  await supabase.rpc("set_active_account", { p_account: id });
  revalidatePath("/", "layout");
  // Une fiche d'article de l'ancienne boutique n'existe pas dans la nouvelle : retour à l'accueil.
  const back = String(formData.get("back") ?? "/");
  redirect(back === "/boutiques" ? "/boutiques" : "/");
}

export async function createShop(_prev: ShopFormState, formData: FormData): Promise<ShopFormState> {
  const supabase = await createClient();
  if (!supabase) return { error: NOT_READY };
  const name = String(formData.get("name") ?? "").trim();
  const prefix = String(formData.get("prefix") ?? "").trim().toUpperCase();
  if (!name) return { error: "Donnez un nom à la boutique (par exemple « Maman »)." };
  if (!/^[A-Z]{1,3}$/.test(prefix)) return { error: "La lettre des numéros : 1 à 3 lettres, sans chiffre (par exemple M)." };
  const { error } = await supabase.rpc("create_shop", { p_name: name, p_prefix: prefix });
  if (error) {
    if (/sert déjà/.test(error.message)) return { error: `La lettre ${prefix} sert déjà à une autre boutique : choisissez-en une autre.` };
    if (/function|schema cache/i.test(error.message)) return { error: NOT_READY };
    return { error: "Boutique non créée, réessayez dans un instant." };
  }
  revalidatePath("/", "layout");
  redirect("/");
}

export async function renameShop(_prev: ShopFormState, formData: FormData): Promise<ShopFormState> {
  const supabase = await createClient();
  if (!supabase) return { error: NOT_READY };
  const id = String(formData.get("shop") ?? "");
  const name = String(formData.get("name") ?? "").trim().slice(0, 40);
  if (!name) return { error: "Le nom ne peut pas être vide." };
  const { error } = await supabase.from("accounts").update({ name }).eq("id", id);
  if (error) return { error: "Nom non enregistré, réessayez." };
  revalidatePath("/", "layout");
  return { saved: true };
}

/** Oublie le compte Vinted relié : l'extension redemandera au prochain envoi. */
export async function unlinkVinted(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const id = String(formData.get("shop") ?? "");
  if (!supabase || !id) return;
  await supabase.rpc("link_vinted_account", { p_account: id, p_member_id: "", p_login: "" });
  revalidatePath("/", "layout");
}

/**
 * L'extension a vu sur Vinted le compte ouvert et VOUS avez confirmé « c'est bien le compte de … ».
 * Vendia l'enregistre sur la boutique.
 */
export async function linkVinted(shopId: string, memberId: string, login: string): Promise<{ ok: boolean; error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { ok: false };
  if (!/^\d{1,20}$/.test(memberId)) return { ok: false };
  const { error } = await supabase.rpc("link_vinted_account", { p_account: shopId, p_member_id: memberId, p_login: login.slice(0, 80) });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/", "layout");
  return { ok: true };
}
