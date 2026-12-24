import type Stripe from "stripe";
import { paiementBranche, stripe, synchroniser } from "@/lib/abonnement/stripe";

/**
 * Stripe prévient ici à chaque paiement, renouvellement, refus ou arrêt.
 * Le message ne sert que de sonnette : la signature est vérifiée, puis l'abonnement est relu chez Stripe.
 */
const SUIVIS = new Set<string>([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
]);

export async function POST(request: Request) {
  if (!paiementBranche()) return new Response("Paiement non branché", { status: 503 });
  const corps = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(corps, request.headers.get("stripe-signature") ?? "", process.env.STRIPE_WEBHOOK_SECRET ?? "");
  } catch {
    return new Response("Signature refusée", { status: 400 });
  }
  if (!SUIVIS.has(event.type)) return new Response("ignoré");
  const { customer } = event.data.object as { customer?: string | { id: string } | null };
  const id = typeof customer === "string" ? customer : customer?.id;
  if (!id) return new Response("sans client");
  try {
    await synchroniser(id);
  } catch (e) {
    // Réponse d'erreur : Stripe renverra le message plus tard.
    console.error("stripe:", event.type, event.id, e);
    return new Response("À renvoyer", { status: 500 });
  }
  return new Response("ok");
}
