import Link from "next/link";
import { Card, CardTitle } from "@/components/ui/card";
import { getOffre } from "@/lib/abonnement/abonnement";
import { vendeurComplet } from "@/lib/abonnement/regles";
import { paiementBranche } from "@/lib/abonnement/stripe";
import { getAcces } from "@/lib/acces/acces";
import { OffreForm } from "./offre-form";

/** Réservé au propriétaire : le prix, et ce que la loi demande d'afficher sur le vendeur. */
export async function OffreReglages() {
  const offre = await getOffre();
  if (!offre || !(await getAcces()).interne) return null;
  const reste = [vendeurComplet(offre) ? null : "remplir vos coordonnées ci-dessous", paiementBranche() ? null : "relier votre compte Stripe"].filter(Boolean);
  return (
    <Card id="abonnement">
      <CardTitle aside="ce que paient vos clients">Abonnement</CardTitle>
      <div className="flex flex-col gap-4">
        <p className="m-0 text-sm">
          <b>{reste.length ? "Paiement fermé." : "Paiement ouvert."}</b> {reste.length ? `Il reste à : ${reste.join(", ")}. ` : ""}
          <Link href="/abonnement" className="rv-lien">
            Voir la page
          </Link>
        </p>
        <OffreForm offre={offre} />
      </div>
    </Card>
  );
}
