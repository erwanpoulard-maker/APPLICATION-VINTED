import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { vendeurComplet, type Offre } from "./regles";
import { paiementBranche } from "./stripe";

/** Prix et vendeur. Null tant que la base n'a pas reçu « ajout-abonnement.sql ». */
export const getOffre = cache(async (): Promise<Offre | null> => {
  const supabase = await createClient();
  const { data } = (await supabase?.rpc("subscription_offer")) ?? { data: null };
  return data?.[0] ?? null;
});

/** On peut payer : Stripe est branché et le vendeur est identifié. */
export async function venteOuverte(): Promise<boolean> {
  const offre = await getOffre();
  return offre !== null && vendeurComplet(offre) && paiementBranche();
}

/** L'abonnement de la personne connectée, tel que Stripe l'a dit la dernière fois. */
export const getAbonnement = cache(async () => {
  const supabase = await createClient();
  const { data } =
    (await supabase
      ?.from("user_access")
      .select("stripe_customer_id, stripe_subscription_id, subscription_status, period_end, cancel_at, subscribed_at, withdrawn_at")
      .maybeSingle()) ?? { data: null };
  return data;
});
