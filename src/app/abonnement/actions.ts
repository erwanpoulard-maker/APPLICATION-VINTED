"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAbonnement, getOffre, venteOuverte } from "@/lib/abonnement/abonnement";
import { estOuvert, finRetractation, montantRemise, premierPaiement } from "@/lib/abonnement/regles";
import { arreterMaintenant, clientDe, coupon, portail, stripe, synchroniser, tarif } from "@/lib/abonnement/stripe";
import { getAcces } from "@/lib/acces/acces";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export interface AboState {
  error?: string;
}

const RATE = "Stripe n’a pas répondu, rien n’a été débité. Réessayez dans un instant.";

async function origine() {
  const h = await headers();
  return h.get("origin") ?? `https://${h.get("host")}`;
}

async function personne() {
  const supabase = await createClient();
  const { data } = (await supabase?.auth.getUser()) ?? { data: null };
  return data?.user ?? null;
}

/** Ouvre la page de paiement de Stripe. */
export async function sAbonner(_prev: AboState, formData: FormData): Promise<AboState> {
  const user = await personne();
  if (!user?.email) redirect("/connexion");
  if (formData.get("accord") !== "oui") return { error: "Cochez la case pour accepter les conditions." };
  const [acces, offre, ouvert, abo] = await Promise.all([getAcces(), getOffre(), venteOuverte(), getAbonnement()]);
  if (!offre || !ouvert) return { error: "Le paiement n’est pas encore ouvert." };
  if (acces.statut !== "essai" && acces.statut !== "fini") return { error: "Votre compte n’a pas besoin d’abonnement." };
  // Le prix a pu changer depuis l'ouverture de la page : on ne fait jamais payer un autre prix que celui affiché.
  if (Number(formData.get("prix")) !== offre.price_cents) {
    revalidatePath("/abonnement");
    return { error: "Le prix vient de changer. Vérifiez-le, puis recommencez." };
  }

  let url: string | null = null;
  let deja = false;
  try {
    const customer = await clientDe(user.id, user.email, abo?.stripe_customer_id ?? null);
    // Une ancienne page de paiement restée ouverte ne doit pas faire payer deux fois.
    const { data: ouvertes } = await stripe().checkout.sessions.list({ customer, status: "open", limit: 100 });
    for (const s of ouvertes) await stripe().checkout.sessions.expire(s.id);
    deja = await synchroniser(customer);
    if (!deja) {
      const retire = montantRemise(offre.price_cents, acces.remise);
      const debut = premierPaiement(acces.finEssai);
      const base = await origine();
      const session = await stripe().checkout.sessions.create({
        mode: "subscription",
        customer,
        client_reference_id: user.id,
        line_items: [{ price: await tarif(offre.price_cents), quantity: 1 }],
        ...(retire ? { discounts: [{ coupon: await coupon(offre.price_cents, retire, acces.remise ?? 0) }] } : {}),
        subscription_data: {
          metadata: { user_id: user.id, conditions_acceptees: new Date().toISOString() },
          ...(debut ? { trial_end: Math.floor(debut.getTime() / 1000) } : {}),
        },
        locale: "fr",
        success_url: `${base}/abonnement?paye=1`,
        cancel_url: `${base}/abonnement`,
      });
      url = session.url;
    }
  } catch (e) {
    console.error("abonnement:", e);
    return { error: RATE };
  }
  redirect(deja ? "/abonnement?paye=1" : (url ?? "/abonnement"));
}

/** Carte et factures, sur la page de Stripe. */
export async function gererPaiement(): Promise<AboState> {
  const abo = (await personne()) ? await getAbonnement() : null;
  if (!abo?.stripe_customer_id) return { error: "Aucun paiement sur ce compte." };
  let url: string;
  try {
    url = await portail(abo.stripe_customer_id, `${await origine()}/abonnement?paye=1`);
  } catch (e) {
    console.error("portail:", e);
    return { error: "Stripe n’a pas répondu, réessayez dans un instant." };
  }
  redirect(url);
}

/** Résilie à la fin du mois déjà payé, ou annule cette résiliation. */
export async function resilier(_prev: AboState, formData: FormData): Promise<AboState> {
  const abo = (await personne()) ? await getAbonnement() : null;
  if (!abo?.stripe_customer_id || !abo.stripe_subscription_id || !estOuvert(abo.subscription_status)) return { error: "Aucun abonnement en cours." };
  const reprendre = formData.get("reprendre") === "oui";
  try {
    if (abo.subscription_status === "past_due" && !reprendre) await arreterMaintenant(abo.stripe_customer_id);
    else {
      await stripe().subscriptions.update(abo.stripe_subscription_id, { cancel_at_period_end: !reprendre });
      await synchroniser(abo.stripe_customer_id);
    }
  } catch (e) {
    console.error("résiliation:", e);
    return { error: "Rien n’a changé : Stripe n’a pas répondu. Réessayez dans un instant." };
  }
  revalidatePath("/", "layout");
  return {};
}

/** Renonce à l'achat dans les 14 jours : arrêt immédiat, et le propriétaire voit qu'il doit rembourser. */
export async function renoncer(): Promise<AboState> {
  const user = await personne();
  const abo = user ? await getAbonnement() : null;
  if (!user || !abo?.stripe_customer_id || !abo.subscribed_at || !estOuvert(abo.subscription_status)) return { error: "Aucun abonnement en cours." };
  if (finRetractation(abo.subscribed_at).getTime() < Date.now()) return { error: "Le délai de 14 jours est passé. Vous pouvez résilier." };
  try {
    const { error } = await createAdminClient().rpc("subscription_withdraw", { p_user: user.id });
    if (error) throw error;
    await arreterMaintenant(abo.stripe_customer_id);
  } catch (e) {
    console.error("rétractation:", e);
    return { error: "Votre demande n’a pas abouti, réessayez dans un instant." };
  }
  revalidatePath("/", "layout");
  return {};
}
