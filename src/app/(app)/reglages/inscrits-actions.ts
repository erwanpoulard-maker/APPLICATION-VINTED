"use server";

import { refresh } from "next/cache";
import { arreterMaintenant, paiementBranche } from "@/lib/abonnement/stripe";
import { createClient } from "@/lib/supabase/server";

// Chaque fonction owner_… vérifie dans la base que la personne est bien le propriétaire de Vendia.

export interface LienState {
  error?: string;
  code?: string;
}

const entier = (v: FormDataEntryValue | null) => Number(String(v ?? "").trim());

export async function creerLien(_prev: LienState, formData: FormData): Promise<LienState> {
  const percent = entier(formData.get("percent"));
  const uses = entier(formData.get("uses"));
  if (!Number.isInteger(percent) || percent < 1 || percent > 100) return { error: "La remise va de 1 à 100 %." };
  if (!Number.isInteger(uses) || uses < 1 || uses > 1000) return { error: "Indiquez combien de personnes peuvent s’en servir (1 à 1000)." };
  const supabase = await createClient();
  const { data, error } = (await supabase?.rpc("owner_create_link", { p_label: String(formData.get("label") ?? ""), p_percent: percent, p_max_uses: uses })) ?? { data: null, error: true };
  if (error || !data) return { error: "Lien non créé, réessayez." };
  refresh();
  return { code: data };
}

export async function arreterLien(formData: FormData): Promise<void> {
  const supabase = await createClient();
  await supabase?.rpc("owner_stop_link", { p_code: String(formData.get("code") ?? "") });
  refresh();
}

export interface ChangerState {
  error?: string;
}

export async function changerAcces(_prev: ChangerState, formData: FormData): Promise<ChangerState> {
  const user = String(formData.get("user") ?? "");
  const supabase = await createClient();
  if (!supabase) return {};
  // Offrir ou couper l'accès d'un abonné arrête d'abord ses paiements. Sinon il paierait pour rien.
  // Réservé au propriétaire : pour les autres, cette lecture est refusée par la base. PGRST202 : pas encore d'abonnements.
  const { data, error } = await supabase.rpc("owner_subscribers");
  if (error && error.code !== "PGRST202") return { error: "Non enregistré, réessayez." };
  const abonne = data?.find((a) => a.user_id === user);
  if (abonne) {
    if (!paiementBranche()) return { error: "Stripe n’est pas relié : impossible d’arrêter ses paiements." };
    try {
      await arreterMaintenant(abonne.stripe_customer_id);
    } catch (e) {
      console.error("arrêt abonnement:", e);
      return { error: "Stripe n’a pas arrêté ses paiements, rien n’a changé. Réessayez." };
    }
  }
  const r = await supabase.rpc("owner_set_access", { p_user: user, p_status: String(formData.get("status") ?? "") });
  if (r.error) return { error: "Non enregistré, réessayez." };
  refresh();
  return {};
}

export interface EssaiState {
  error?: string;
  saved?: boolean;
}

export async function reglerEssai(_prev: EssaiState, formData: FormData): Promise<EssaiState> {
  const days = entier(formData.get("days"));
  const max = entier(formData.get("max"));
  if (!Number.isInteger(days) || days < 1 || days > 90) return { error: "L’essai dure de 1 à 90 jours." };
  if (!Number.isInteger(max) || max < 0 || max > 1000) return { error: "Indiquez un nombre d’essais entre 0 et 1000." };
  const supabase = await createClient();
  const { error } = (await supabase?.rpc("owner_config", { p_trial_days: days, p_max_trials: max })) ?? { error: true };
  if (error) return { error: "Réglage non enregistré, réessayez." };
  refresh();
  return { saved: true };
}
