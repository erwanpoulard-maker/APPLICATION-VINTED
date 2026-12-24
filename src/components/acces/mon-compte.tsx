import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Card, CardTitle } from "@/components/ui/card";
import { getAcces } from "@/lib/acces/acces";
import { createClient } from "@/lib/supabase/server";
import { seDeconnecter } from "./actions";
import { RemiseForm } from "./remise-form";

const jour = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });

/** Réglages : quel compte est ouvert, jusqu'à quand, et la sortie. */
export async function MonCompte() {
  const supabase = await createClient();
  const [acces, user] = await Promise.all([getAcces(), supabase?.auth.getUser()]);
  return (
    <Card id="compte">
      <CardTitle aside="votre accès à Vendia">Mon compte</CardTitle>
      <div className="flex flex-col items-start gap-4">
        <p className="m-0 text-sm">
          <span className="block font-bold break-all">{user?.data.user?.email ?? "Compte inconnu"}</span>
          {acces.finEssai ? (
            <span className="text-muted">
              Essai jusqu’au {jour.format(new Date(acces.finEssai))}
              {acces.remise ? `, puis ${acces.remise} % de remise sur l’abonnement` : ""}.
            </span>
          ) : acces.statut === "offert" ? (
            <span className="text-muted">Accès offert.</span>
          ) : acces.statut === "paye" ? (
            <span className="text-muted">Abonné.</span>
          ) : null}
        </p>
        {acces.finEssai || acces.statut === "paye" ? (
          <Link href="/abonnement" className="rv-lien text-sm">
            {acces.statut === "paye" ? "Gérer ou résilier mon abonnement" : "Voir l’abonnement"}
          </Link>
        ) : null}
        {acces.finEssai ? <RemiseForm /> : null}
        <form action={seDeconnecter}>
          <Button type="submit">Se déconnecter</Button>
        </form>
      </div>
    </Card>
  );
}
