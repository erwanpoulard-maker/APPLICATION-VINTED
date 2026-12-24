import Link from "next/link";
import { Suspense } from "react";
import { RemiseForm } from "@/components/acces/remise-form";
import { LogoV } from "@/components/ui/icons";
import { lireCode } from "@/lib/acces/essai";
import { createClient } from "@/lib/supabase/server";
import { InscriptionForm } from "./form";

export const metadata = { title: "Créer un compte" };

export default function InscriptionPage({ searchParams }: PageProps<"/inscription">) {
  return (
    <main className="rv-porte">
      <h1 aria-label="Vendia">
        <LogoV />
        <span aria-hidden="true">ENDIA</span>
      </h1>
      <div className="rv-porte-papier">
        <Suspense fallback={<h2 className="m-0 text-[26px] leading-tight font-bold">Créer votre compte</h2>}>
          <Contenu searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function Contenu({ searchParams }: { searchParams: PageProps<"/inscription">["searchParams"] }) {
  const { remise } = await searchParams;
  const code = typeof remise === "string" ? lireCode(remise) : null;
  const supabase = await createClient();
  const { data: auth } = (await supabase?.auth.getClaims()) ?? { data: null };

  if (auth?.claims)
    return (
      <>
        <Titre texte="Vous avez déjà un compte ouvert" />
        {code ? <RemiseForm initial={code} /> : null}
        <Link href="/" className="rv-lien mt-5 self-start">
          Aller dans ma boutique
        </Link>
      </>
    );

  const { data } = (await supabase?.rpc("signup_info", { p_code: code })) ?? { data: null };
  const info = data?.[0];
  const offert = info?.percent === 100;
  const connexion = (
    <p className="m-0 mt-5 text-sm">
      Déjà un compte ?{" "}
      <Link href="/connexion" className="rv-lien">
        Se connecter
      </Link>
    </p>
  );

  if (!info || (!info.trial_open && !offert))
    return (
      <>
        <Titre texte={info ? "Plus de place pour le moment" : "Bientôt ouvert"} />
        <p className="m-0">{info ? "Tous les essais sont pris. Revenez dans quelques jours." : "La création de compte n’est pas encore ouverte."}</p>
        {connexion}
      </>
    );

  return (
    <>
      <Titre texte={offert ? "Votre accès est offert" : `Essayez Vendia ${info.trial_days} jours`} />
      <p className="m-0 mb-5">
        {offert
          ? "Créez votre compte, il n’y a rien à payer."
          : `Gratuit et sans carte bancaire.${info.percent ? ` Votre remise de ${info.percent} % est gardée pour l’abonnement.` : ""}`}
      </p>
      {remise && !info.percent ? (
        <p className="m-0 mb-4 border border-warn-line bg-warn-soft px-3 py-2 text-sm text-warn-ink">Ce lien de remise n’est plus valable. Vous pouvez quand même commencer un essai.</p>
      ) : null}
      <InscriptionForm remise={info.percent ? code : null} bouton={offert ? "Créer mon compte" : "Commencer l’essai"} />
      {connexion}
      {offert ? null : (
        <p className="m-0 mt-2 text-sm">
          <Link href="/abonnement" className="rv-lien">
            Voir le prix après l’essai
          </Link>
        </p>
      )}
    </>
  );
}

function Titre({ texte }: { texte: string }) {
  return <h2 className="m-0 mb-3 text-[26px] leading-tight font-bold">{texte}</h2>;
}
