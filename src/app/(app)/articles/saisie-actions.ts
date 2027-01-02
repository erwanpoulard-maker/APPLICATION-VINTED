"use server";

import { createClient } from "@/lib/supabase/server";
import { matchSize } from "@/lib/catalog/vinted";
import { CONDITION_LABELS, type ItemCondition } from "@/lib/domain/status";
import { NUMERO_ABSENT, normaliserNumero } from "@/lib/domain/numero";
import { parseEurosToCents } from "@/lib/money";
import { colonneAbsente } from "@/lib/supabase/colonnes";
import { getReadiness, readyStatus } from "@/lib/data/readiness";
import { etapeDe, type Etape } from "@/lib/revers/etapes";

export type Champ = "numero" | "taille" | "prix" | "achat" | "etat";

export interface Saisie {
  error?: string;
  /** Valeur retenue, telle qu'elle est enregistrée (la taille prend l'écriture exacte de Vinted). */
  texte?: string | null;
  prix?: number | null;
  etape?: Etape;
  manque?: string[];
}

/** Enregistre une seule information d'un article, tapée là où elle est affichée : tableau, fiche, « Finir ». */
export async function saisir(itemId: string, champ: Champ, valeur: string): Promise<Saisie> {
  const supabase = await createClient();
  if (!supabase) return { error: "Base de données non branchée." };
  const { data: item } = await supabase.from("items").select("id, current_price_cents, target_price_cents, floor_price_cents, categories(key)").eq("id", itemId).single();
  if (!item) return { error: "Article introuvable." };
  const brut = valeur.trim();
  const pasEnregistre = { error: "Non enregistré, réessayez." };
  const sortie: Saisie = {};

  if (champ === "prix") {
    const cents = parseEurosToCents(brut.replace(/€/g, ""));
    if (cents == null || cents <= 0 || cents > 10_000_00) return { error: "Tapez un prix en euros, par exemple 18 ou 12,50." };
    const avant = item.current_price_cents;
    if (cents !== avant) {
      const { error } = await supabase
        .from("price_history")
        .insert({ item_id: itemId, price_cents: cents, kind: avant == null ? "estimation" : cents < avant ? "baisse" : "hausse" });
      if (error) return pasEnregistre;
      // Un prix visé ou un plancher ne peut pas rester au-dessus du prix affiché.
      const vise = item.target_price_cents != null && item.target_price_cents > cents ? cents : item.target_price_cents;
      const plancher = item.floor_price_cents != null && item.floor_price_cents > cents ? cents : item.floor_price_cents;
      if (vise !== item.target_price_cents || plancher !== item.floor_price_cents)
        await supabase.from("items").update({ target_price_cents: vise, floor_price_cents: plancher }).eq("id", itemId);
    }
    sortie.prix = cents;
  } else if (champ === "achat") {
    const cents = brut ? parseEurosToCents(brut.replace(/€/g, "")) : null;
    if (brut && (cents == null || cents > 10_000_00)) return { error: "Tapez le prix payé, par exemple 3 ou 4,50." };
    const { error } = await supabase.from("items").update({ purchase_price_cents: cents }).eq("id", itemId);
    // Le prix d'achat ne change ni l'étape ni ce qui manque pour publier.
    return error ? pasEnregistre : { prix: cents };
  } else if (champ === "taille") {
    const taille = brut ? (matchSize(item.categories?.key, brut) ?? brut.slice(0, 60)) : null;
    const { error } = await supabase.from("items").update({ size_label: taille }).eq("id", itemId);
    if (error) return pasEnregistre;
    sortie.texte = taille;
  } else if (champ === "etat") {
    if (brut && !(brut in CONDITION_LABELS)) return { error: "État inconnu." };
    const { error } = await supabase
      .from("items")
      .update({ condition: (brut || null) as ItemCondition | null })
      .eq("id", itemId);
    if (error) return pasEnregistre;
    sortie.texte = brut || null;
  } else {
    const numero = normaliserNumero(brut);
    const { error } = await supabase.from("items").update({ numero }).eq("id", itemId);
    if (error) return colonneAbsente(error) ? { error: NUMERO_ABSENT } : pasEnregistre;
    // Un numéro ne change ni l'étape ni ce qui manque pour publier.
    return { texte: numero };
  }

  const [{ data: apres }, pret] = await Promise.all([supabase.from("items").select("status").eq("id", itemId).single(), getReadiness(supabase, [itemId])]);
  if (apres) sortie.etape = etapeDe(readyStatus(apres.status, pret.get(itemId)));
  sortie.manque = pret.get(itemId)?.missing ?? [];
  return sortie;
}
