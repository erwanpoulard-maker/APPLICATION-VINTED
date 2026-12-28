import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type Statut = "proprietaire" | "essai" | "offert" | "paye" | "fini" | "coupe";

export interface Acces {
  statut: Statut | null;
  /** Outils internes (Trouver, Argent…) : seulement le propriétaire de Vendia. */
  interne: boolean;
  /** Essai ou abonnement fini, ou accès coupé : la base refuse déjà toute écriture. */
  ferme: boolean;
  finEssai: string | null;
  remise: number | null;
}

/** Tant que la base n'a pas reçu « ajout-comptes.sql », il n'y a qu'un compte : le sien. */
const AVANT: Acces = { statut: "proprietaire", interne: true, ferme: false, finEssai: null, remise: null };
const INCONNU: Acces = { statut: null, interne: false, ferme: false, finEssai: null, remise: null };

/** L'accès de la personne connectée (lu une fois par page). */
export const getAcces = cache(async (): Promise<Acces> => {
  const supabase = await createClient();
  if (!supabase) return AVANT;
  const { data, error } = await supabase.from("user_access").select("status, trial_ends_at, discount_percent").maybeSingle();
  // PGRST205 / 42P01 : la table n'existe pas encore.
  if (error) return error.code === "PGRST205" || error.code === "42P01" ? AVANT : INCONNU;
  if (!data) return INCONNU;
  const statut = data.status as Statut;
  return {
    statut,
    interne: statut === "proprietaire",
    ferme: statut === "coupe" || statut === "fini" || (statut === "essai" && Date.parse(data.trial_ends_at ?? "") <= Date.now()),
    finEssai: statut === "essai" ? data.trial_ends_at : null,
    remise: data.discount_percent,
  };
});
