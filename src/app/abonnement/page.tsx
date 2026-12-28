import Link from "next/link";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ui/button";
import { LogoV } from "@/components/ui/icons";
import { getAbonnement, getOffre, venteOuverte } from "@/lib/abonnement/abonnement";
import { finRetractation, montantRemise, premierPaiement } from "@/lib/abonnement/regles";
import { paiementBranche, synchroniser } from "@/lib/abonnement/stripe";
import { getAcces } from "@/lib/acces/acces";
import { formatCents } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { GererForm, PayerForm, RenoncerForm, ReprendreForm, ResilierForm } from "./boutons";

export const metadata = { title: "Abonnement" };

const jour = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });
const leJour = (d: Date | string) => jour.format(new Date(d));

const COMPRIS = [
  "Vos photos triées par vêtement",
  "Titre, description et prix préparés",
  "Vos brouillons Vinted remplis par l’extension",
  "Votre stock et vos bordereaux au même endroit",
  "4 000 photos lues par l’IA chaque mois",
];

export default function AbonnementPage({ searchParams }: PageProps<"/abonnement">) {
  return (
    <main className="rv-porte">
      <Suspense fallback={<div />}>
        <Affiche />
      </Suspense>
      <div className="rv-porte-papier">
        <Suspense fallback={<Titre texte="Votre abonnement" />}>
          <Contenu searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Affiche() {
  const offre = await getOffre();
  return (
    <section className="rv-tarif">
      <Link href="/" aria-label="Vendia, retour à l’accueil">
        <LogoV />
      </Link>
      <ul>
        {COMPRIS.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      {offre ? (
        <h1>
          {formatCents(offre.price_cents, { round: true })}
          <small>par mois, sans engagement</small>
        </h1>
      ) : (
        <h1>Vendia</h1>
      )}
    </section>
  );
}

async function Contenu({ searchParams }: { searchParams: PageProps<"/abonnement">["searchParams"] }) {
  const { paye } = await searchParams;
  const supabase = await createClient();
  const { data: auth } = (await supabase?.auth.getClaims()) ?? { data: null };
  const [offre, ouvert] = await Promise.all([getOffre(), venteOuverte()]);

  if (!auth?.claims)
    return (
      <>
        <Titre texte={offre ? `Essayez d’abord ${offre.trial_days} jours` : "Bientôt ouvert"} />
        {offre ? (
          <>
            <p className="m-0 mb-5">Gratuit et sans carte bancaire. Ensuite, vous choisissez de vous abonner ou non.</p>
            <ButtonLink href="/inscription" variant="primary">
              Créer un compte
            </ButtonLink>
          </>
        ) : null}
        <p className="m-0 mt-5 text-sm">
          Déjà un compte ?{" "}
          <Link href="/connexion" className="rv-lien">
            Se connecter
          </Link>
        </p>
        <Pied />
      </>
    );

  // Au retour de Stripe, on relit tout de suite l'abonnement, sans attendre son message.
  let abo = await getAbonnement();
  if (paye && abo?.stripe_customer_id && paiementBranche()) {
    await synchroniser(abo.stripe_customer_id).catch((e) => console.error("retour de paiement:", e));
    const relu = await supabase
      ?.from("user_access")
      .select("stripe_customer_id, stripe_subscription_id, subscription_status, period_end, cancel_at, subscribed_at, withdrawn_at")
      .maybeSingle();
    abo = relu?.data ?? abo;
  }
  const acces = await getAcces();

  if (acces.interne)
    return (
      <>
        <Titre texte="Voici la page de vos clients" />
        <p className="m-0 mb-5">
          Votre compte ne paie rien.{" "}
          {ouvert ? "Le paiement est ouvert." : "Le paiement n’est pas encore ouvert : ce qu’il reste à faire est écrit dans Réglages."}
        </p>
        <ButtonLink href="/reglages#abonnement">Prix et coordonnées</ButtonLink>
        <Pied />
      </>
    );

  if (acces.statut === "offert" || acces.statut === "coupe" || acces.statut === null)
    return (
      <>
        <Titre texte={acces.statut === "offert" ? "Votre accès est offert" : "Accès fermé"} />
        <p className="m-0">{acces.statut === "offert" ? "Il n’y a rien à payer." : "L’abonnement n’est pas possible sur ce compte."}</p>
        {abo?.stripe_customer_id && paiementBranche() ? (
          <div className="mt-5">
            <GererForm />
          </div>
        ) : null}
        <Pied />
      </>
    );

  const prix = offre ? offre.price_cents - montantRemise(offre.price_cents, acces.remise) : 0;

  if (acces.statut === "paye" && abo) {
    const enAttente = abo.subscription_status === "trialing";
    const refuse = abo.subscription_status === "past_due";
    const fin = abo.cancel_at;
    const retractation = abo.subscribed_at ? finRetractation(abo.subscribed_at) : null;
    return (
      <>
        <Titre texte={refuse ? "Votre paiement a été refusé" : fin ? "Abonnement résilié" : paye ? "Merci, c’est fait" : "Vous êtes abonné"} />
        <p className="m-0 mb-5">
          {refuse
            ? "Votre accès reste ouvert quelques jours. Changez de carte pour le garder."
            : fin
              ? `Votre accès reste ouvert jusqu’au ${leJour(fin)}. Plus aucun paiement ne partira.`
              : abo.period_end
                ? `${enAttente ? "Premier" : "Prochain"} paiement le ${leJour(abo.period_end)}.`
                : "Votre accès est ouvert."}
        </p>
        <div className="flex flex-col items-start gap-4">
          {fin && !refuse ? <ReprendreForm /> : null}
          {refuse ? null : (
            <Link href="/" className="rv-lien">
              Aller dans ma boutique
            </Link>
          )}
          <GererForm />
        </div>
        <div className="mt-5 flex flex-col items-start border-t-2 border-ink pt-3">
          {fin ? null : (
            <ResilierForm
              effet={
                refuse || !abo.period_end
                  ? "Votre accès se ferme tout de suite et plus aucun paiement ne partira. Vos articles et vos photos sont gardés."
                  : `Votre accès reste ouvert jusqu’au ${leJour(abo.period_end)}, puis se ferme. Plus aucun paiement ne partira. Vos articles et vos photos sont gardés.`
              }
            />
          )}
          {retractation && retractation > new Date() ? (
            <RenoncerForm effet={`Possible jusqu’au ${leJour(retractation)}. Votre accès se ferme tout de suite, et ce que vous avez payé pour cet abonnement vous est remboursé sous 14 jours.`} />
          ) : null}
        </div>
        <Pied />
      </>
    );
  }

  const debut = premierPaiement(acces.finEssai);
  return (
    <>
      {acces.statut === "fini" && abo?.withdrawn_at ? (
        <p role="status" className="m-0 mb-5 bg-pin-soft px-3 py-2 text-sm text-pin-ink">
          Rétractation reçue le {new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Paris" }).format(new Date(abo.withdrawn_at))}. Ce que vous avez payé vous est remboursé sous 14 jours.
        </p>
      ) : null}
      <Titre texte={acces.statut === "fini" ? "Reprendre Vendia" : "S’abonner à Vendia"} />
      {paye && ouvert ? (
        <p role="status" className="m-0 mb-5 bg-warn-soft px-3 py-2 text-sm text-warn-ink">Stripe n’a pas encore confirmé de paiement. Rechargez la page dans une minute, avant de recommencer.</p>
      ) : null}
      {offre ? (
        <dl className="rv-recap">
          <div>
            <dt>Abonnement, par mois</dt>
            <dd>{formatCents(offre.price_cents)}</dd>
          </div>
          {prix < offre.price_cents ? (
            <>
              <div>
                <dt>Votre remise de {acces.remise} %, gardée chaque mois</dt>
                <dd>−{formatCents(offre.price_cents - prix)}</dd>
              </div>
              <div>
                <dt>Vous payez, par mois</dt>
                <dd>{formatCents(prix)}</dd>
              </div>
            </>
          ) : null}
          <div>
            <dt>Premier paiement</dt>
            <dd>{debut ? leJour(debut) : "aujourd’hui"}</dd>
          </div>
        </dl>
      ) : null}
      {offre && ouvert ? (
        <>
          <PayerForm prix={offre.price_cents} bouton={debut ? "S’abonner, avec obligation de paiement" : `Payer ${formatCents(prix)}`} />
          <p className="m-0 mt-4 text-sm text-subtle">Le paiement se fait chez Stripe. Vendia ne voit jamais votre numéro de carte. Vous résiliez ici, quand vous voulez.</p>
        </>
      ) : (
        <p className="m-0">Le paiement ouvre bientôt.</p>
      )}
      <Pied />
    </>
  );
}

function Titre({ texte }: { texte: string }) {
  return <h2 className="m-0 mb-3 text-[26px] leading-tight font-bold">{texte}</h2>;
}

function Pied() {
  return (
    <p className="m-0 mt-6 text-sm">
      <Link href="/conditions" className="underline">
        Conditions et mentions légales
      </Link>
    </p>
  );
}
