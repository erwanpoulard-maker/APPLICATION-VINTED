import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { LogoMark } from "@/components/ui/icons";
import { getOffre } from "@/lib/abonnement/abonnement";
import { vendeurComplet } from "@/lib/abonnement/regles";
import { formatCents } from "@/lib/money";

export const metadata = { title: "Conditions et mentions légales" };

export default function ConditionsPage() {
  return (
    <main className="mx-auto max-w-[44rem] px-5 py-10">
      <Link href="/abonnement" aria-label="Vendia, l’abonnement" className="block w-14">
        <LogoMark size={56} />
      </Link>
      <h1 className="mt-6 mb-8 text-[clamp(30px,5vw,44px)] leading-tight font-bold">Conditions et mentions légales</h1>
      <Suspense fallback={null}>
        <Texte />
      </Suspense>
    </main>
  );
}

async function Texte() {
  const o = await getOffre();
  if (!o || !vendeurComplet(o)) return <p>Vendia n’est pas encore en vente. Cette page sera remplie avant l’ouverture.</p>;
  return (
    <div className="flex flex-col gap-8">
      <Partie titre="Qui vend Vendia">
        <p>
          {o.seller_name}
          <br />
          <span className="whitespace-pre-line">{o.seller_address}</span>
          <br />
          SIREN ou SIRET : {o.seller_siren}
          <br />
          {o.seller_email}, {o.seller_phone}
          {o.seller_vat ? (
            <>
              <br />
              {o.seller_vat}
            </>
          ) : null}
        </p>
        <p>Site hébergé par Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, États-Unis.</p>
        <p>Vendia est un outil indépendant. Il n’appartient pas à Vinted et n’est pas validé par Vinted.</p>
      </Partie>
      <Partie titre="Ce que vous achetez">
        <p>Un accès en ligne à Vendia, qui range vos photos, prépare vos annonces et remplit vos brouillons Vinted avec une extension pour Chrome. Il faut un ordinateur avec Chrome pour l’extension et une connexion internet.</p>
        <p>C’est toujours vous qui relisez et publiez vos annonces. Vous restez responsable de leur contenu et du respect des règles de Vinted.</p>
        <p>L’IA peut se tromper sur une marque, une taille ou un prix. Vérifiez avant de publier.</p>
      </Partie>
      <Partie titre="Prix et paiement">
        <p>L’abonnement coûte {formatCents(o.price_cents)} par mois, tout compris, moins votre remise si vous en avez une. Il se renouvelle chaque mois jusqu’à votre résiliation.</p>
        <p>Si vous vous abonnez pendant votre essai gratuit, le premier paiement attend la fin de l’essai, sauf s’il reste environ deux jours ou moins. La date est affichée avant de payer.</p>
        <p>Le paiement passe par Stripe. Si une carte est refusée, l’accès reste ouvert le temps de nouveaux essais de paiement, puis se ferme.</p>
        <p>Le prix d’un abonnement en cours ne change pas sans que vous soyez prévenu et puissiez résilier avant.</p>
      </Partie>
      <Partie titre="Résilier">
        <p>
          Sans engagement et sans frais, à tout moment, sur la page{" "}
          <Link href="/abonnement" className="font-bold underline">
            Abonnement
          </Link>{" "}
          ou en écrivant à {o.seller_email}. L’accès reste ouvert jusqu’à la fin du mois payé. Vos articles et vos photos sont gardés, vous pouvez demander leur suppression.
        </p>
      </Partie>
      <Partie titre="Changer d’avis dans les 14 jours">
        <p>Vous pouvez renoncer à votre abonnement dans les 14 jours après l’avoir pris, sans donner de raison, sur la page Abonnement ou en écrivant à {o.seller_email}. L’accès se ferme et ce que vous avez payé est remboursé sous 14 jours, avec le même moyen de paiement.</p>
      </Partie>
      <Partie titre="Garanties et réclamations">
        <p>Vous bénéficiez de la garantie légale de conformité pour les services numériques pendant toute la durée de l’abonnement. En cas de panne ou de défaut, écrivez à {o.seller_email}.</p>
        {o.seller_mediator ? <p>Si nous ne trouvons pas de solution, vous pouvez saisir gratuitement le médiateur de la consommation : {o.seller_mediator}.</p> : null}
        <p>Ces conditions suivent le droit français.</p>
      </Partie>
      <Partie titre="Vos données">
        <p>Vendia garde votre adresse e-mail, vos articles, vos photos et vos bordereaux, pour faire marcher votre compte. Rien n’est vendu.</p>
        <p>Ces services y ont accès pour leur part du travail : Supabase (données et photos, serveurs à Paris), Vercel (site), Anthropic (lecture des photos par l’IA) et Stripe (paiement).</p>
        <p>Vous pouvez demander à voir, corriger, récupérer ou supprimer vos données en écrivant à {o.seller_email}. Vous pouvez aussi saisir la CNIL.</p>
      </Partie>
    </div>
  );
}

function Partie({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t-2 border-ink pt-4 [&_p]:m-0">
      <h2 className="m-0 text-[22px] leading-tight font-bold">{titre}</h2>
      {children}
    </section>
  );
}
