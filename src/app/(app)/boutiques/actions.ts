"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { nextShopName, suggestPrefix } from "@/lib/shops/prefix";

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
  // Après un déplacement : on ouvre directement la fiche dans sa nouvelle boutique.
  if (/^\/articles\/[A-Z]{1,3}-\d{1,6}$/.test(back)) redirect(back);
  redirect(back === "/boutiques" || back === "/importer" ? back : "/");
}

/** Nouvelle boutique en un clic : « Boutique N », numéros avec la première lettre libre. */
export async function createShop(_prev: ShopFormState, _formData: FormData): Promise<ShopFormState> {
  const supabase = await createClient();
  if (!supabase) return { error: NOT_READY };
  const { data, error: listError } = await supabase.rpc("my_shops");
  if (listError) return { error: NOT_READY };
  const shops = data ?? [];
  const name = nextShopName(shops.map((s) => s.name));
  const prefix = suggestPrefix("", shops.map((s) => s.prefix ?? ""));
  if (!prefix) return { error: "Vous avez déjà 26 boutiques : impossible d’en créer une de plus." };
  const { error } = await supabase.rpc("create_shop", { p_name: name, p_prefix: prefix });
  if (error) {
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

/** Article rangé dans la mauvaise boutique : il part dans l'autre, avec tout ce qui va avec. */
export async function moveItemToShop(itemId: string, targetId: string): Promise<{ code?: string; error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: NOT_READY };
  const { data, error } = await supabase.rpc("move_item_to_shop", { p_item: itemId, p_target: targetId });
  if (error) return { error: /function|schema cache/i.test(error.message) ? NOT_READY : "Déplacement impossible, réessayez dans un instant." };
  // Pas de rafraîchissement ici : la fiche n'existe plus dans cette boutique, on garde le message
  // « Déplacé… » à l'écran. La boutique est relue au prochain changement de page.
  return { code: data ?? undefined };
}

/**
 * L'extension a vu sur Vinted un compte relié à aucune boutique : la boutique suivante
 * (« Boutique 2 »…) se crée toute seule pour lui. La boutique ouverte ne change pas.
 */
export async function createShopForVinted(memberId: string, login: string): Promise<{ id?: string; name?: string; created?: boolean; error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: NOT_READY };
  if (!/^\d{1,20}$/.test(memberId)) return { error: "Compte Vinted inconnu." };
  const { data, error } = await supabase.rpc("create_shop_for_vinted", { p_member_id: memberId, p_login: login.slice(0, 80) });
  if (error) return { error: /function|schema cache/i.test(error.message) ? NOT_READY : "Boutique non créée, réessayez dans un instant." };
  const row = data?.[0];
  revalidatePath("/", "layout");
  return row ? { id: row.id, name: row.name, created: row.created } : { error: "Boutique non créée." };
}
