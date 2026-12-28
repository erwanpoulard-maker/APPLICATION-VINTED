import "server-only";

import Stripe from "stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { abonnementRetenu, estOuvert } from "./regles";

/** Une clé d'essai sur le vrai site ouvrirait Vendia avec une fausse carte : elle ne compte pas. */
export function paiementBranche(): boolean {
  const cle = process.env.STRIPE_SECRET_KEY ?? "";
  if (!cle || !process.env.STRIPE_WEBHOOK_SECRET || !process.env.SUPABASE_SECRET_KEY) return false;
  return process.env.VERCEL_ENV !== "production" || cle.includes("_live_");
}

let client: Stripe | null = null;
export function stripe(): Stripe {
  client ??= new Stripe(process.env.STRIPE_SECRET_KEY ?? "", { appInfo: { name: "Vendia" } });
  return client;
}

const absent = (e: unknown) => e instanceof Stripe.errors.StripeInvalidRequestError && e.code === "resource_missing";
const dejaFait = (e: unknown) => e instanceof Stripe.errors.StripeInvalidRequestError && e.code === "resource_already_exists";

/** Le client Stripe de cette personne, créé à son premier passage. */
export async function clientDe(userId: string, email: string, connu: string | null): Promise<string> {
  if (connu) {
    try {
      const c = await stripe().customers.retrieve(connu);
      if (!("deleted" in c && c.deleted)) return c.id;
    } catch (e) {
      if (!absent(e)) throw e;
    }
  }
  const cree = await stripe().customers.create(
    { email, preferred_locales: ["fr"], metadata: { user_id: userId } },
    { idempotencyKey: `vendia-client-${userId}-${connu ?? "premier"}` },
  );
  const { error } = await createAdminClient().rpc("subscription_customer", { p_user: userId, p_customer: cree.id });
  if (error) throw error;
  return cree.id;
}

/** Le tarif mensuel chez Stripe, créé la première fois que ce prix sert. */
export async function tarif(cents: number): Promise<string> {
  const cle = `vendia-mois-${cents}`;
  const { data } = await stripe().prices.list({ lookup_keys: [cle], active: true, limit: 1 });
  if (data[0]) return data[0].id;
  try {
    await stripe().products.create({ id: "vendia", name: "Vendia, abonnement mensuel" });
  } catch (e) {
    if (!dejaFait(e)) throw e;
  }
  const prix = await stripe().prices.create({
    product: "vendia",
    currency: "eur",
    unit_amount: cents,
    recurring: { interval: "month" },
    lookup_key: cle,
    transfer_lookup_key: true,
  });
  return prix.id;
}

/** La remise, au centime près et pour toute la durée de l'abonnement. */
export async function coupon(prix: number, retire: number, percent: number): Promise<string> {
  const id = `vendia-${prix}-moins-${retire}`;
  try {
    await stripe().coupons.create({ id, name: `Remise ${percent} %`, amount_off: retire, currency: "eur", duration: "forever" });
  } catch (e) {
    if (!dejaFait(e)) throw e;
  }
  return id;
}

/** Page de Stripe pour changer de carte et retrouver ses factures. Résilier se fait dans Vendia. */
export async function portail(customer: string, retour: string): Promise<string> {
  const { data } = await stripe().billingPortal.configurations.list({ active: true, limit: 100 });
  const config =
    data.find((c) => c.metadata?.vendia === "1") ??
    (await stripe().billingPortal.configurations.create({
      features: { invoice_history: { enabled: true }, payment_method_update: { enabled: true } },
      metadata: { vendia: "1" },
    }));
  const session = await stripe().billingPortal.sessions.create({ customer, return_url: retour, configuration: config.id, locale: "fr" });
  return session.url;
}

const date = (s: number | null | undefined) => (s ? new Date(s * 1000).toISOString() : null);

/**
 * Relit chez Stripe où en est cette personne et le recopie dans la base.
 * On relit toujours, au lieu de croire le contenu du message reçu : l'ordre des messages n'est pas garanti.
 * Renvoie vrai si l'abonnement donne accès.
 */
export async function synchroniser(customer: string): Promise<boolean> {
  const lu = new Date().toISOString();
  const { data } = await stripe().subscriptions.list({ customer, status: "all", limit: 100 });
  const s = abonnementRetenu(data);
  const fin = s?.items.data[0]?.current_period_end;
  const { error } = await createAdminClient().rpc("subscription_sync", {
    p_customer: customer,
    p_subscription: s?.id ?? null,
    p_status: s?.status ?? null,
    p_period_end: date(fin),
    p_cancel_at: date(s?.cancel_at ?? (s?.cancel_at_period_end ? fin : null)),
    p_started_at: date(s?.start_date),
    p_read_at: lu,
  });
  if (error) throw error;
  return estOuvert(s?.status);
}

/** Arrête tout de suite les abonnements en cours : plus aucun paiement ne partira. */
export async function arreterMaintenant(customer: string): Promise<void> {
  const { data } = await stripe().subscriptions.list({ customer, status: "all", limit: 100 });
  for (const s of data) {
    if (s.status !== "canceled" && s.status !== "incomplete_expired") await stripe().subscriptions.cancel(s.id);
  }
  await synchroniser(customer);
}
