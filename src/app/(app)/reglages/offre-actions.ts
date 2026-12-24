"use server";

import { refresh } from "next/cache";
import { parseEurosToCents } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";

const CHAMPS = ["prix", "nom", "siren", "adresse", "email", "telephone", "tva", "mediateur"] as const;

export interface OffreState {
  error?: string;
  saved?: boolean;
  /** Ce qui vient d'être tapé, pour ne rien perdre en cas d'erreur. */
  valeurs?: Record<(typeof CHAMPS)[number], string>;
}

/** La base vérifie que la personne est bien le propriétaire de Vendia. */
export async function enregistrerOffre(_prev: OffreState, formData: FormData): Promise<OffreState> {
  const valeurs = Object.fromEntries(CHAMPS.map((c) => [c, String(formData.get(c) ?? "").trim()])) as NonNullable<OffreState["valeurs"]>;
  const cents = parseEurosToCents(valeurs.prix);
  if (cents === null || cents < 100 || cents > 50000) return { error: "Le prix va de 1 à 500 € par mois.", valeurs };
  const supabase = await createClient();
  const { error } = (await supabase?.rpc("owner_set_offer", {
    p_price_cents: cents,
    p_name: valeurs.nom,
    p_address: valeurs.adresse,
    p_siren: valeurs.siren,
    p_email: valeurs.email,
    p_phone: valeurs.telephone,
    p_vat: valeurs.tva,
    p_mediator: valeurs.mediateur,
  })) ?? { error: true };
  if (error) return { error: "Non enregistré, réessayez.", valeurs };
  refresh();
  return { saved: true, valeurs };
}
