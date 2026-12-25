"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parseEurosToCents } from "@/lib/money";

export type Montant = "vente" | "achat" | "frais" | "envoi";

/** Enregistre un seul montant d'un article : prix d'achat, prix de vente, frais ou envoi à votre charge. */
export async function saisirMontant(itemId: string, champ: Montant, valeur: string): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };
  const brut = valeur.replace(/€/g, "").trim();
  const cents = brut ? parseEurosToCents(brut) : champ === "achat" ? null : 0;
  if (brut && cents == null) return { error: "Tapez un montant en euros, par exemple 4 ou 0,30." };
  if ((cents ?? 0) > 10_000_00) return { error: "Ce montant paraît trop grand." };
  if (champ === "vente" && !cents) return { error: "Tapez la somme reçue pour cette vente." };

  const { data, error } =
    champ === "achat"
      ? await supabase.from("items").update({ purchase_price_cents: cents }).eq("id", itemId).select("id")
      : await supabase
          .from("sales")
          .update(champ === "vente" ? { sale_price_cents: cents! } : champ === "frais" ? { fees_cents: cents! } : { shipping_cents: cents! })
          .eq("item_id", itemId)
          .select("item_id");
  if (error || !data?.length) return { error: "Non enregistré, réessayez." };
  refresh();
  return {};
}
